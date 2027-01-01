"use server";
import { BRAND } from "@omelora/sunrise/brand";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { attempt, field } from "@/lib/clubs/action";
import { leadersOf, requireClubAdvisor, requireClubEditor } from "@/lib/clubs/access";
import { log } from "@/lib/clubs/db";
import { activateForEvent, joinEvent } from "@/lib/clubs/events";
import { createFundraiser, pauseClub } from "@/lib/clubs/fundraisers";
import { isEmail } from "@/lib/clubs/domain";
import type { FormState } from "@/lib/clubs/form";
import { olderPagesOf } from "@/lib/clubs/records";
import { nudgeAdvisor } from "@/lib/clubs/reminders";
import { tellStaff, trySendMail } from "@/lib/mail";
import { BRIDGE_URL, SITE_URL } from "@/lib/urls";
import { POLICY } from "@/lib/clubs/policy";
import { ClubError, endTerms, inviteLeader, joinProject, planOf } from "@/lib/clubs/registration";

const actor = (s: { as: string }) => (s.as === "staff" ? "staff" as const : "leader" as const);
const oneOf = (form: FormData, name: string, options: string[], message: string) => {
  const v = field(form, name, 30);
  if (!options.includes(v)) throw new ClubError(message);
  return v;
};

export async function saveSetup(teamId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const me = await requireClubEditor(teamId);
    const data = {
      schoolType: oneOf(form, "schoolType", ["college", "high-school", "other"], "Select your school type."),
      schoolPermission: oneOf(form, "schoolPermission", ["yes", "asking"], "Let us know whether your school has approved online payments."),
      phones: oneOf(form, "phones", ["allowed", "limited", "not-allowed"], "Let us know whether students can use phones at school."),
      audienceSize: oneOf(form, "audienceSize", ["small", "medium", "large"], "Estimate how many people your club could reach."),
      advisorName: field(form, "advisorName", 120) || null, advisorEmail: field(form, "advisorEmail").toLowerCase() || null, restrictions: field(form, "restrictions", 1000) || null,
    };
    if (data.advisorEmail && !isEmail(data.advisorEmail)) throw new ClubError("Check your advisor's email address.");
    if (data.schoolType === "high-school" && !data.advisorEmail) throw new ClubError("High school clubs are required to have an advisor. Please add their name and email address.");
    const before = await prisma.clubProfile.findUnique({ where: { teamId } });
    const sameAdvisor = data.advisorEmail === (before?.advisorEmail ?? null);
    // Once an advisor asks to see each one, only they can turn that off.
    const advisorApproval = data.schoolType !== "high-school" ? null : sameAdvisor && before?.advisorApproval === "advisor" ? "advisor"
      : before?.advisorApproval === "advisor" ? "yes" : oneOf(form, "advisorApproval", ["yes", "no"], "Let us know whether your advisor needs to approve each fundraiser.");
    if (form.get("agree") !== "on") throw new ClubError("Your club must agree to accept payments online in order to fundraise with us.");
    if (before?.advisorDecision === "no" && data.advisorEmail !== before.advisorEmail && !me.staff) throw new ClubError(`Your advisor has withdrawn approval, so your advisor can't be changed here. Please email ${BRAND.email}.`);
    const now = new Date();
    // A new advisor hasn't answered yet.
    const newAdvisor = data.advisorEmail !== (before?.advisorEmail ?? null) ? { advisorDecision: null, advisorDecidedAt: null, advisorDecidedBy: null } : {};
    const values = { ...data, advisorApproval, ...newAdvisor, activatedAt: before?.activatedAt ?? now, ...(before?.policyVersion === POLICY.version ? {} : { policyVersion: POLICY.version, policyAcceptedAt: now, policyAcceptedBy: me.email }) };
    await prisma.clubProfile.upsert({ where: { teamId }, create: { teamId, ...values }, update: values });
    if ("advisorDecision" in newAdvisor) await prisma.clubFundraiser.updateMany({ where: { teamId, status: { not: "published" } }, data: { advisorOkAt: null, advisorOkBy: null } });
    if (data.advisorEmail && data.advisorEmail !== before?.advisorEmail) await trySendMail({
      to: data.advisorEmail, subject: `You're listed as the advisor for ${me.club.name}`, heading: `${me.club.name} named you as its advisor`,
      body: [
        `${me.email} listed you as the advisor for this club, which would like to raise funds online for one of our projects. We're a youth-led organization that provides schools and learning centers with books, technology and other essential resources.`,
        "Students never handle funds, and no page is published until your school has approved online payments and our team has reviewed it.",
        data.schoolType === "high-school" ? "The club can begin planning now, but nothing will be published without your approval. Sign in with this email address to review its plans and respond. " + (advisorApproval === "no" ? "The club indicated that you don't need to approve each fundraiser individually. You can change this setting once you've signed in." : "You'll also be asked to approve each fundraiser.") : "Sign in with this email address to view the club's plans. You can also withdraw the club's approval there at any time.",
        `Our guide for advisors: ${SITE_URL}/advisors`,
        "If you don't advise this club, please reply and we'll remove you.",
      ],
      action: { label: "See the club", url: `${BRIDGE_URL}/clubs/${teamId}` },
    });
    else if (data.advisorEmail && advisorApproval === "no" && before?.schoolType === "high-school" && before.advisorApproval !== "no") await trySendMail({
      to: data.advisorEmail, subject: `${me.club.name} updated its approval settings`, heading: "Individual fundraiser approval is now off",
      body: [`${me.email} indicated that you don't need to approve each of ${me.club.name}'s fundraisers. If this isn't correct, you can turn it back on from the club's page.`], action: { label: "Open the club", url: `${BRIDGE_URL}/clubs/${teamId}` },
    });
    if (!before?.activatedAt) { await log({ kind: "club_activated", actor: actor(me), teamId }); redirect(await firstPage(teamId, me) ?? `/clubs/${teamId}/fundraisers/new`); }
    redirect(`/clubs/${teamId}`);
  });
}

/** They picked an idea and a day when they signed up, so start that page for them. Null if they still have to choose. */
async function firstPage(teamId: string, me: Awaited<ReturnType<typeof requireClubEditor>>) {
  const plan = await planOf(teamId);
  if (!plan?.idea || !plan.date || !plan.projectId || await prisma.clubFundraiser.count({ where: { teamId } })) return null;
  try {
    const f = await createFundraiser({ teamId, teamName: me.club.name, projectId: plan.projectId, ideaKey: plan.idea, date: plan.date, email: me.email, actor: actor(me) });
    return `/clubs/${teamId}/fundraisers/${f.id}/edit`;
  } catch (error) { if (!(error instanceof ClubError)) console.error("[clubs] first page", teamId, error); return null; }
}

/** The advisor's yes or no. A no stops anything new, pauses pages that are open, and tells us and the club. */
export async function advise(teamId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const me = await requireClubAdvisor(teamId);
    const advisorDecision = oneOf(form, "decision", ["yes", "no"], "Select yes or no.");
    const profile = await prisma.clubProfile.update({ where: { teamId }, data: { advisorDecision, advisorDecidedAt: new Date(), advisorDecidedBy: me.email, ...(advisorDecision === "yes" ? { schoolPermission: "yes" } : {}) } });
    const { changed, failed } = await pauseClub(teamId, advisorDecision === "no");
    const older = advisorDecision === "no" ? await olderPagesOf(teamId, (await prisma.clubFundraiser.findMany({ where: { teamId }, select: { airtableId: true } })).map((f) => f.airtableId)) : [];
    const said = advisorDecision === "yes" ? "approved your club" : "asked us to stop";
    await Promise.all((await leadersOf(teamId)).map((l) => trySendMail({
      to: l.email, subject: `Your advisor ${said}`, heading: `Your advisor ${said}`,
      body: [advisorDecision === "yes" ? "Your school approval is now complete. Once we've also approved your fundraiser, you can publish it. Any paused pages have been reopened." : "Your active pages have been paused, and new fundraisers can't be published for now. We recommend speaking with your advisor about their concerns. They can sign in to approve the club at any time."],
      action: { label: "Open your club", url: `${BRIDGE_URL}/clubs/${teamId}` },
    })));
    if (advisorDecision === "no") await tellStaff({ subject: `${me.club.name}'s advisor declined`, heading: `${me.club.name}'s advisor withdrew approval`, body: [`${me.email === profile.advisorEmail && profile.advisorName ? profile.advisorName : me.email} declined approval, so new fundraisers can't be published. ${changed ? `We paused ${changed} active ${changed === 1 ? "page" : "pages"}.` : "No pages were active."}`, ...(failed.length ? [`We couldn't reach Givebutter, so please close these checkouts manually: ${failed.join(", ")}.`] : []), ...(older.length ? [`Its older pages have also been paused on our site: ${older.map((p) => p.name).join(", ")}. Their Givebutter forms are still open, so please close them manually if this decision is permanent.`] : [])], action: { label: "Open the club", url: `${BRIDGE_URL}/clubs/${teamId}` } });
    redirect(`/clubs/${teamId}`);
  });
}

/** Turn reminder emails for a club on or off. The latest choice counts. */
export async function setReminders(teamId: string, on: boolean): Promise<FormState> {
  return attempt(async () => { const me = await requireClubEditor(teamId); await log({ kind: on ? "reminders_on" : "reminders_off", actor: actor(me), teamId }); });
}

/** Email the advisor again. Once a day at most, so nobody gets buried. */
export async function remindAdvisor(teamId: string, fundraiserId: string, title: string): Promise<FormState> {
  return attempt(async () => {
    const me = await requireClubEditor(teamId), profile = await prisma.clubProfile.findUnique({ where: { teamId } });
    if (!profile?.advisorEmail) throw new ClubError("Add your advisor's email address to your club details first.");
    if (profile.advisorDecision === "no") throw new ClubError("Your advisor has withdrawn approval. Please speak with them first.");
    if (!(await nudgeAdvisor({ teamId, name: me.club.name, advisorEmail: profile.advisorEmail, fundraiserId, title }))) throw new ClubError("We've already sent your advisor a reminder today. Asking in person may be quicker.");
    return { ok: `Sent to ${profile.advisorEmail}.` };
  });
}

/** The advisor asks to approve each fundraiser, or says they don't need to. */
export async function askEachTime(teamId: string, on: boolean): Promise<FormState> {
  return attempt(async () => {
    await requireClubAdvisor(teamId);
    await prisma.clubProfile.update({ where: { teamId }, data: { advisorApproval: on ? "advisor" : "no" } });
    redirect(`/clubs/${teamId}`);
  });
}

/** Join a shared event. The club's page is made for it, and its advisor hears right away. */
export async function enterEvent(teamId: string, event: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const me = await requireClubEditor(teamId);
    await activateForEvent(teamId, { schoolType: field(form, "schoolType", 20), agreed: form.get("agreeOnline") === "yes", approval: field(form, "schoolApproval", 10), email: me.email, actor: actor(me) });
    const id = await joinEvent({ event, teamId, teamName: me.club.name, projectId: field(form, "projectId", 20), email: me.email, actor: actor(me) });
    redirect(`/clubs/${teamId}/fundraisers/${id}`);
  });
}

export async function join(teamId: string, projectId: string): Promise<FormState> {
  return attempt(async () => { const me = await requireClubEditor(teamId); await joinProject(teamId, projectId, actor(me)); redirect(`/clubs/${teamId}/fundraisers/new?project=${encodeURIComponent(projectId)}`); });
}

/** Invite someone. With "handover" on, the person inviting steps down once it's accepted. */
export async function invite(teamId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const me = await requireClubEditor(teamId);
    const leaders = await leadersOf(teamId, { fresh: true });
    const mine = leaders.find((l) => l.email === me.email);
    const handover = form.get("handover") === "on";
    if (handover && !mine) throw new ClubError("Only a current leader can transfer their role.");
    const email = field(form, "email");
    const url = await inviteLeader({ teamId, teamName: me.club.name, email, invitedBy: mine?.name ?? me.email, actor: actor(me), replaces: handover ? mine!.termIds : undefined });
    return { ok: `Invitation sent to ${email}. You can also share this link with them: ${url}` };
  });
}

export async function removeLeader(teamId: string, email: string): Promise<FormState> {
  return attempt(async () => {
    const me = await requireClubEditor(teamId);
    const leaders = await leadersOf(teamId, { fresh: true });
    const leader = leaders.find((l) => l.email === email);
    if (!leader) throw new ClubError("This person is no longer a leader.");
    if (leaders.length === 1 && !me.staff) throw new ClubError("Every club needs at least one leader. Please invite someone else first.");
    await endTerms(leader.termIds, `removed by ${me.email}`);
    await log({ kind: "leader_removed", actor: actor(me), teamId });
    if (email === me.email && !me.staff) redirect("/clubs");
  });
}

export async function cancelInvite(teamId: string, id: string): Promise<FormState> {
  return attempt(async () => { await requireClubEditor(teamId); await prisma.clubInvite.deleteMany({ where: { id, teamId, usedAt: null } }); });
}
