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
      schoolType: oneOf(form, "schoolType", ["college", "high-school", "other"], "Pick your kind of school."),
      schoolPermission: oneOf(form, "schoolPermission", ["yes", "asking"], "Tell us if your school has said yes to online payments."),
      phones: oneOf(form, "phones", ["allowed", "limited", "not-allowed"], "Tell us about phones at your school."),
      audienceSize: oneOf(form, "audienceSize", ["small", "medium", "large"], "Tell us how many people you could reach."),
      advisorName: field(form, "advisorName", 120) || null, advisorEmail: field(form, "advisorEmail").toLowerCase() || null, restrictions: field(form, "restrictions", 1000) || null,
    };
    if (data.advisorEmail && !isEmail(data.advisorEmail)) throw new ClubError("Check your advisor's email.");
    if (data.schoolType === "high-school" && !data.advisorEmail) throw new ClubError("High school clubs need an advisor. Add their name and email.");
    const before = await prisma.clubProfile.findUnique({ where: { teamId } });
    const sameAdvisor = data.advisorEmail === (before?.advisorEmail ?? null);
    // Once an advisor asks to see each one, only they can turn that off.
    const advisorApproval = data.schoolType !== "high-school" ? null : sameAdvisor && before?.advisorApproval === "advisor" ? "advisor"
      : before?.advisorApproval === "advisor" ? "yes" : oneOf(form, "advisorApproval", ["yes", "no"], "Tell us if your advisor needs to approve each fundraiser.");
    if (form.get("agree") !== "on") throw new ClubError("Your club has to agree to online payments to fundraise with us.");
    if (before?.advisorDecision === "no" && data.advisorEmail !== before.advisorEmail && !me.staff) throw new ClubError(`Your advisor asked us to stop, so you can't change advisors yourself. Write to ${BRAND.email}.`);
    const now = new Date();
    // A new advisor hasn't answered yet.
    const newAdvisor = data.advisorEmail !== (before?.advisorEmail ?? null) ? { advisorDecision: null, advisorDecidedAt: null, advisorDecidedBy: null } : {};
    const values = { ...data, advisorApproval, ...newAdvisor, activatedAt: before?.activatedAt ?? now, ...(before?.policyVersion === POLICY.version ? {} : { policyVersion: POLICY.version, policyAcceptedAt: now, policyAcceptedBy: me.email }) };
    await prisma.clubProfile.upsert({ where: { teamId }, create: { teamId, ...values }, update: values });
    if ("advisorDecision" in newAdvisor) await prisma.clubFundraiser.updateMany({ where: { teamId, status: { not: "published" } }, data: { advisorOkAt: null, advisorOkBy: null } });
    if (data.advisorEmail && data.advisorEmail !== before?.advisorEmail) await trySendMail({
      to: data.advisorEmail, subject: `You're listed as the advisor for ${me.club.name}`, heading: `${me.club.name} named you as its advisor`,
      body: [
        `${me.email} told us you advise this club. The club wants to raise money online for one of our projects, which get supplies and computers to learning centers.`,
        "Students never handle the money, and nothing goes live until your school says yes to online payments and we've read the page.",
        data.schoolType === "high-school" ? "The club can plan now, but it can't go live until you approve. Sign in with this email address to see what it's planning and give your answer. " + (advisorApproval === "no" ? "The club told us you don't need to approve each fundraiser. If you'd like to, you can turn that on there." : "You'll approve each fundraiser too.") : "If you'd like to see what the club is planning, sign in with this email address. You can also ask us to stop it there.",
        `How it works, for advisors: ${SITE_URL}/advisors`,
        "If you don't advise this club, reply and we'll take you off.",
      ],
      action: { label: "See the club", url: `${BRIDGE_URL}/clubs/${teamId}` },
    });
    else if (data.advisorEmail && advisorApproval === "no" && before?.schoolType === "high-school" && before.advisorApproval !== "no") await trySendMail({
      to: data.advisorEmail, subject: `${me.club.name} changed what it asks you`, heading: "You won't be asked about each fundraiser",
      body: [`${me.email} told us you don't need to approve each of ${me.club.name}'s fundraisers. If that's wrong, turn it back on from the club's page.`], action: { label: "Open the club", url: `${BRIDGE_URL}/clubs/${teamId}` },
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
    const advisorDecision = oneOf(form, "decision", ["yes", "no"], "Pick yes or no.");
    const profile = await prisma.clubProfile.update({ where: { teamId }, data: { advisorDecision, advisorDecidedAt: new Date(), advisorDecidedBy: me.email, ...(advisorDecision === "yes" ? { schoolPermission: "yes" } : {}) } });
    const { changed, failed } = await pauseClub(teamId, advisorDecision === "no");
    const older = advisorDecision === "no" ? await olderPagesOf(teamId, (await prisma.clubFundraiser.findMany({ where: { teamId }, select: { airtableId: true } })).map((f) => f.airtableId)) : [];
    const said = advisorDecision === "yes" ? "approved your club" : "asked us to stop";
    await Promise.all((await leadersOf(teamId)).map((l) => trySendMail({
      to: l.email, subject: `Your advisor ${said}`, heading: `Your advisor ${said}`,
      body: [advisorDecision === "yes" ? "That's the yes you needed from your school. Once we've approved your fundraiser too, you can publish it. Any page that was paused is open again." : "Nothing new can go live for now, and any open page is paused, so nobody can pay. Talk to your advisor about what they need. If they change their mind, they can sign in and say yes."],
      action: { label: "Open your club", url: `${BRIDGE_URL}/clubs/${teamId}` },
    })));
    if (advisorDecision === "no") await tellStaff({ subject: `${me.club.name}'s advisor said no`, heading: `${me.club.name}'s advisor asked us to stop`, body: [`${me.email === profile.advisorEmail && profile.advisorName ? profile.advisorName : me.email} said no. Nothing new can go live. ${changed ? `We paused ${changed} open ${changed === 1 ? "page" : "pages"}.` : "No pages were open."}`, ...(failed.length ? [`Givebutter didn't answer, so close these checkouts by hand: ${failed.join(", ")}.`] : []), ...(older.length ? [`Its older pages are paused on our site too: ${older.map((p) => p.name).join(", ")}. Their Givebutter forms are still open, so close those by hand if this is for good.`] : [])], action: { label: "Open the club", url: `${BRIDGE_URL}/clubs/${teamId}` } });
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
    if (!profile?.advisorEmail) throw new ClubError("Add your advisor's email in your club details first.");
    if (profile.advisorDecision === "no") throw new ClubError("Your advisor asked us to stop. Talk to them first.");
    if (!(await nudgeAdvisor({ teamId, name: me.club.name, advisorEmail: profile.advisorEmail, fundraiserId, title }))) throw new ClubError("We already emailed them again today. Try asking in person.");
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
    if (handover && !mine) throw new ClubError("Only a leader can hand over their own place.");
    const email = field(form, "email");
    const url = await inviteLeader({ teamId, teamName: me.club.name, email, invitedBy: mine?.name ?? me.email, actor: actor(me), replaces: handover ? mine!.termIds : undefined });
    return { ok: `Invite sent to ${email}. You can also send them this link: ${url}` };
  });
}

export async function removeLeader(teamId: string, email: string): Promise<FormState> {
  return attempt(async () => {
    const me = await requireClubEditor(teamId);
    const leaders = await leadersOf(teamId, { fresh: true });
    const leader = leaders.find((l) => l.email === email);
    if (!leader) throw new ClubError("They're not a leader anymore.");
    if (leaders.length === 1 && !me.staff) throw new ClubError("A club needs at least one leader. Invite someone else first.");
    await endTerms(leader.termIds, `removed by ${me.email}`);
    await log({ kind: "leader_removed", actor: actor(me), teamId });
    if (email === me.email && !me.staff) redirect("/clubs");
  });
}

export async function cancelInvite(teamId: string, id: string): Promise<FormState> {
  return attempt(async () => { await requireClubEditor(teamId); await prisma.clubInvite.deleteMany({ where: { id, teamId, usedAt: null } }); });
}
