"use server";
import { createRecord, updateRecord } from "@/lib/airtable/client";
import { sendMail, trySendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { attempt, field } from "@/lib/clubs/action";
import { requireStaff } from "@/lib/clubs/access";
import { ideaByKey } from "@/lib/clubs/catalog";
import { log, withLock } from "@/lib/clubs/db";
import { dollars, isDate } from "@/lib/clubs/domain";
import type { FormState } from "@/lib/clubs/form";
import { approve, finish, getFundraiser, refreshSettlements, requestChanges } from "@/lib/clubs/fundraisers";
import { personalMessage, position } from "@/lib/clubs/follow-up";
import { findProject, getClub, links, readFresh, str, today } from "@/lib/clubs/records";
import { nudgeAdvisor, season, seasonOf } from "@/lib/clubs/reminders";
import { approveRegistration, ClubError, declineRegistration } from "@/lib/clubs/registration";
import { BRIDGE_URL } from "@/lib/urls";

// Every action checks for staff itself. A page being hidden isn't protection.

export async function decide(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    if (field(form, "decision", 10) === "decline") { await declineRegistration(id, field(form, "note", 600), by); return; }
    const teamId = field(form, "teamId", 20);
    if (!teamId) throw new ClubError("Pick which club this is.");
    await approveRegistration(id, { teamId, by, actor: "staff", endOthers: form.get("endOthers") === "on" });
  });
}

/** A link that lets a club's first leader straight in. Same Recruitments links liaisons already send. */
export async function inviteClub(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    const project = await findProject(field(form, "projectId", 20)), name = field(form, "name", 160), picked = field(form, "teamId", 20);
    if (!project?.open) throw new ClubError("Pick an open project.");
    const event = field(form, "event", 40) ? await prisma.sharedEvent.findFirst({ where: { id: field(form, "event", 40), status: "open" } }) : null;
    const url = await withLock("clubs:admit", async () => {
      let club = picked ? await getClub(picked) : null;
      if (!club) {
        if (!name) throw new ClubError("Pick a club or type a new name.");
        if ((await readFresh("Teams")).some((t) => str(t.fields["Team Name"]).toLowerCase() === name.toLowerCase())) throw new ClubError("We already have a club with that name. Pick it from the list.");
        const made = await createRecord("Teams", { "Team Name": name, Status: "Approved", Notes: `Invited by ${by}` });
        club = { id: made.id, name, location: "" };
      }
      const row = await createRecord("Recruitments", { "Club Name": club.name, Project: [project.id], Team: [club.id] });
      return event ? `${BRIDGE_URL}/join?event=${event.slug}&invite=${row.id.slice(3)}` : `${BRIDGE_URL}/join/${project.slug || project.id}?invite=${row.id.slice(3)}`;
    });
    return { ok: `Send this link to the club's leader: ${url}` };
  });
}

/** One reminder now, to whoever the club is waiting on. At most one a day for each club. With a fundraiser, it's about that one, whichever project it's for. */
export async function remindNow(teamId: string, fundraiserId: string | null): Promise<FormState> {
  return attempt(async () => {
    await requireStaff();
    const f = fundraiserId ? await prisma.clubFundraiser.findFirst({ where: { id: fundraiserId, teamId }, select: { id: true, projectId: true } }) : null;
    const found = (fundraiserId ? f && await seasonOf(f.projectId) : await season())?.clubs.find((c) => c.state.teamId === teamId);
    if (!found) throw new ClubError("That club isn't in this project.");
    const t = f ? { ...found, state: { ...found.state, fundraisers: found.state.fundraisers.filter((x) => x.id === f.id) } } : found;
    const day = today(), p = position(t.state, day);
    if (p.waitingOn === "us") throw new ClubError("This one is waiting on you, not the club.");
    if (p.stage === "with-advisor") {
      if (!t.state.advisorEmail) throw new ClubError("The club hasn't given us an advisor's email.");
      if (!(await nudgeAdvisor({ teamId, name: t.state.name, advisorEmail: t.state.advisorEmail, fundraiserId: p.fundraiser?.id, title: p.fundraiser?.title }))) throw new ClubError("Their advisor already got a reminder today.");
      return { ok: "Sent to their advisor." };
    }
    if (!t.leaders.length) throw new ClubError("Nobody leads this club right now.");
    const kind = `reminder:by-hand:${day}`;
    if (await prisma.clubEvent.findFirst({ where: { kind, teamId } })) throw new ClubError("You already sent this club a reminder today.");
    const m = personalMessage(t.state, p);
    await Promise.all(t.leaders.map((l) => sendMail({ to: l.email, subject: `A quick note about ${t.state.name}`, heading: `Hi ${l.name.split(" ")[0]}`, body: [m.text], action: { label: m.label, url: BRIDGE_URL + m.path } })));
    await prisma.clubEvent.create({ data: { kind, actor: "staff", teamId } });
    return { ok: `Sent to ${t.leaders.length === 1 ? t.leaders[0].name : `${t.leaders.length} leaders`}.` };
  });
}

/** Remember that a club had its kickoff call today, or undo it. The same Airtable field the older admin uses. */
export async function markCall(participationId: string, done: boolean): Promise<FormState> {
  return attempt(async () => {
    await requireStaff();
    if (!(await readFresh("Teams History")).some((r) => r.id === participationId)) throw new ClubError("That club isn't here anymore.");
    await updateRecord("Teams History", participationId, { "Meeting Completed": done ? today() : null });
  });
}

/** Remember that you messaged a club yourself today, or undo it. It stops showing as stuck for a few days. */
export async function markContact(teamId: string, done: boolean): Promise<FormState> {
  return attempt(async () => {
    await requireStaff();
    if (!(await getClub(teamId))) throw new ClubError("That club isn't here anymore.");
    await log({ kind: done ? "contacted" : "contact_undone", actor: "staff", teamId });
  });
}

/** What a club in a closing project told you, and what to do next. Uses the Airtable fields that are already there. */
export async function saveUpdate(participationId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    await requireStaff();
    const row = (await readFresh("Teams History")).find((r) => r.id === participationId), teamId = links(row?.fields.Team)[0], projectId = links(row?.fields.Project)[0];
    if (!row || !teamId || !projectId || !(await getClub(teamId))) throw new ClubError("That club isn't here anymore.");
    const date = field(form, "date", 10), on = field(form, "on", 10), next = field(form, "next", 300), raised = field(form, "raised", 12).replace(/[$,\s]/g, "");
    if ((date && !isDate(date)) || (on && !isDate(on))) throw new ClubError("Pick a real date.");
    if (raised && !/^\d{1,6}(\.\d{1,2})?$/.test(raised)) throw new ClubError("Type the amount like 250 or 250.50.");
    if (next && !on) throw new ClubError("Pick a day for the next step.");
    const cents = raised ? Math.round(Number(raised) * 100) : 0, arrived = form.get("arrived") === "on", sent = arrived || form.get("sent") === "on";
    if (sent && !cents) throw new ClubError("Add how much they raised first.");
    const change = { "Event Date": date || null, "Reported Cents": cents || null, "Funds Submitted": sent ? str(row.fields["Funds Submitted"]) || today() : null };
    if (Object.entries(change).some(([k, v]) => (row.fields[k] ?? null) !== v)) await updateRecord("Teams History", row.id, change);
    // Only when it was edited, so a suggested step never replaces a note you wrote in Airtable.
    if (next !== field(form, "wasNext", 300) || on !== field(form, "wasOn", 10)) await updateRecord("Teams", teamId, { "Next Action": next || null, "Next Action Date": next ? on : null });
    const last = (await prisma.clubEvent.findFirst({ where: { teamId, projectId, kind: { in: ["money_arrived", "money_undone"] } }, orderBy: { at: "desc" } }))?.kind === "money_arrived";
    if (arrived !== last) await log({ kind: arrived ? "money_arrived" : "money_undone", actor: "staff", teamId, projectId });
    return { ok: "Saved." };
  });
}

/** Remember that these clubs were sent their links today, or undo it. */
export async function markSent(ids: string[], sent: boolean): Promise<FormState> {
  return attempt(async () => {
    await requireStaff();
    const known = new Set((await readFresh("Recruitments")).filter((r) => !str(r.fields.Key).startsWith("application:")).map((r) => r.id));
    if (!ids.length || ids.length > 200 || !ids.every((id) => known.has(id))) throw new ClubError("Refresh the page and try again.");
    // Airtable allows five changes a second.
    for (let i = 0; i < ids.length; i += 4) {
      if (i) await new Promise((done) => setTimeout(done, 1000));
      await Promise.all(ids.slice(i, i + 4).map((id) => updateRecord("Recruitments", id, { "Distribution Date": sent ? today() : null, "Distribution Status": sent ? "Distributed" : "Not distributed" })));
    }
    return { ok: sent ? `Marked ${ids.length} as sent.` : "Marked as not sent." };
  });
}

async function find(id: string) { const f = await getFundraiser(id); if (!f) throw new ClubError("That fundraiser isn't here anymore."); return f; }

export async function review(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff(); const f = await find(id);
    if (field(form, "decision", 10) === "approve") await approve(f, by); else await requestChanges(f, field(form, "note", 1500));
  });
}
export async function cancelLive(id: string): Promise<FormState> {
  return attempt(async () => { await requireStaff(); await finish(await find(id), "cancelled", "staff"); });
}

const COST_MOVES: Record<string, string[]> = { requested: ["approved", "declined"], approved: ["paid", "declined"], declined: ["approved"], paid: [] };
/** Record a decision. "Paid" means someone already paid it another way. */
export async function decideCost(costId: string, to: "approved" | "declined" | "paid"): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    const cost = await prisma.clubCost.findUnique({ where: { id: costId }, include: { fundraiser: true } });
    if (!cost || !COST_MOVES[cost.status]?.includes(to)) throw new ClubError("This was already decided. Refresh the page.");
    const { count } = await prisma.clubCost.updateMany({ where: { id: costId, status: cost.status }, data: { status: to, decidedBy: by } });
    if (!count) throw new ClubError("This was already decided. Refresh the page.");
    await log({ kind: "cost_decided", actor: "staff", teamId: cost.fundraiser.teamId, projectId: cost.fundraiser.projectId, fundraiserId: cost.fundraiserId });
    if (to !== "paid") await trySendMail({ to: cost.createdBy, subject: `${cost.label}: ${to === "approved" ? "approved" : "not approved"}`, heading: to === "approved" ? "We'll cover it" : "We can't cover this one", body: [`${cost.label}, ${dollars(cost.amountCents)}.`, to === "approved" ? "We'll arrange the payment with the venue or seller. Please don't pay it yourself." : "Reply to this email if you'd like to talk through other options."], action: { label: "Open your fundraiser", url: `${BRIDGE_URL}/clubs/${cost.fundraiser.teamId}/fundraisers/${cost.fundraiserId}` } });
  });
}

export async function checkBank(): Promise<FormState> {
  return attempt(async () => { await requireStaff(); const r = await refreshSettlements(); return { ok: r.checked ? `Checked ${r.checked} payments. ${r.settled} more reached the bank.` : "Everything we know about is already in the bank." }; });
}

export async function saveIdea(key: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    if (!ideaByKey(key)) throw new ClubError("That idea doesn't exist.");
    const list = (name: string, max: number) => form.getAll(name).filter((v): v is string => typeof v === "string").slice(0, max);
    const data = { enabled: form.get("enabled") === "on", projectIds: list("projectIds", 20), schoolTypes: list("schoolTypes", 3).filter((s) => ["college", "high-school", "other"].includes(s)), note: field(form, "note", 400) || null, updatedBy: by };
    if (data.enabled && !data.schoolTypes.length) throw new ClubError("Pick at least one kind of school, or turn the idea off.");
    await prisma.clubCatalogSetting.upsert({ where: { key }, create: { key, ...data }, update: data });
    return { ok: "Saved." };
  });
}
