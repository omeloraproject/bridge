"use server";
import { comingUp, sameLink } from "@/lib/clubs/chats";
import { createRecord, escapeFormulaString, listAllRecords, updateRecord } from "@/lib/airtable/client";
import { sendMail, trySendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { attempt, field } from "@/lib/clubs/action";
import { leadersOf, requireStaff } from "@/lib/clubs/access";
import { ideaByKey } from "@/lib/clubs/catalog";
import { log, withLock } from "@/lib/clubs/db";
import { dollars, isDate } from "@/lib/clubs/domain";
import type { FormState } from "@/lib/clubs/form";
import { clubMessage, inviteUrl } from "@/lib/clubs/invites";
import { removeClub } from "@/lib/clubs/events";
import { approve, finishOne, getFundraiser, refreshSettlements, requestChanges } from "@/lib/clubs/fundraisers";
import { personalMessage, photosPlease, position } from "@/lib/clubs/follow-up";
import { canSendPhotos } from "@/lib/clubs/photo-rules";
import { sentSoFar } from "@/lib/clubs/photos";
import { getClub, isRecordId, links, num, openProjects, participationsOf, readFresh, str, today } from "@/lib/clubs/records";
import { nudgeAdvisor, season, seasonOf } from "@/lib/clubs/reminders";
import { approveRegistration, ClubError, declineRegistration } from "@/lib/clubs/registration";
import { BRIDGE_URL } from "@/lib/urls";

// Every action checks for staff itself. A page being hidden isn't protection.

export async function decide(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    if (field(form, "decision", 10) === "decline") { await declineRegistration(id, field(form, "note", 600), by); return { done: "Registration declined." }; }
    const teamId = field(form, "teamId", 20);
    if (!teamId) throw new ClubError("Select the matching club.");
    await approveRegistration(id, { teamId, by, actor: "staff", endOthers: form.get("endOthers") === "on" });
    return { done: "Club approved." };
  });
}

/** A link that lets a club's first leader straight in, with a message to send. Same Recruitments links liaisons already send. */
export async function inviteClub(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    const projects = await openProjects(), project = projects.find((p) => p.id === field(form, "projectId", 20)), name = field(form, "name", 160), picked = field(form, "teamId", 20);
    if (!project) throw new ClubError("Select an open project.");
    const event = field(form, "event", 40) ? await prisma.sharedEvent.findFirst({ where: { id: field(form, "event", 40), status: "open" } }) : null;
    const { club, url } = await withLock("clubs:admit", async () => {
      let club = picked ? await getClub(picked) : null;
      if (!club) {
        if (!name) throw new ClubError("Enter the club's name.");
        if ((await listAllRecords("Teams", { filterByFormula: `LOWER(TRIM({Team Name}))='${escapeFormulaString(name.toLowerCase())}'`, fields: ["Team Name"] })).length) throw new ClubError("We already know a club with that name. Please select it from the suggestions.");
        const made = await createRecord("Teams", { "Team Name": name, Status: "Approved", Notes: `Invited by ${by}` });
        club = { id: made.id, name, location: "", instagram: "" };
      }
      const row = await createRecord("Recruitments", { "Club Name": club.name, Project: [project.id], Team: [club.id] });
      return { club, url: inviteUrl(row.id, project, event) };
    });
    return { ok: `The link for ${club.name} is ready.`, copy: { label: "Message to send", text: clubMessage({ name: club.name, url, returning: (await participationsOf(club.id)).length > 0, project, event, projects }) } };
  });
}

/** Save a group chat, and which Fundraisers send their clubs to it. One that nobody picks a chat for uses the usual one. */
export async function saveChat(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    await requireStaff();
    const name = field(form, "name", 120), link = field(form, "link", 400);
    if (!name) throw new ClubError("Enter a name for the group chat.");
    if (!URL.canParse(link) || new URL(link).protocol !== "https:") throw new ClubError("Enter the chat's invite link, starting with https://.");
    if (id && !isRecordId(id)) throw new ClubError("We couldn't find that group chat.");
    const taken = (await readFresh("Team Chats")).find((r) => r.id !== id && str(r.fields.Link).replace(/\/+$/, "") === link.replace(/\/+$/, ""));
    if (taken) throw new ClubError(`That link is already saved as ${str(taken.fields.Name) || "another chat"}.`);
    const fields = { Name: name, Link: link, Region: field(form, "region", 80), "School Year": field(form, "year", 20), Notes: field(form, "notes", 1000) };
    const before = id ? str((await readFresh("Team Chats")).find((r) => r.id === id)?.fields.Link) : link, picked = form.getAll("events").filter((e): e is string => typeof e === "string");
    if (id) await updateRecord("Team Chats", id, fields); else await createRecord("Team Chats", fields);
    // Only what the form showed changes, so a chat saved before an event was made doesn't clear that event's choice.
    for (const e of await comingUp()) {
      if (picked.includes(e.id)) { if (e.chatUrl !== link) await prisma.sharedEvent.update({ where: { id: e.id }, data: { chatUrl: link } }); }
      else if (e.chatUrl && [before, link].some((x) => sameLink(x) === sameLink(e.chatUrl!)) && form.getAll("shown").includes(e.id)) await prisma.sharedEvent.update({ where: { id: e.id }, data: { chatUrl: null } });
    }
    return { done: "Group chat saved." };
  });
}

/** Ask a club for photos from an event that's over. Once a day at most, like every reminder sent by hand. */
export async function askForPhotos(teamId: string, fundraiserId: string): Promise<FormState> {
  return attempt(async () => {
    await requireStaff();
    const day = today(), f = await prisma.clubFundraiser.findFirst({ where: { id: fundraiserId, teamId, sharedEventId: { not: null } } });
    if (!f || !canSendPhotos(f, day)) throw new ClubError("This club can share photos once its event has taken place.");
    const sent = await sentSoFar(f);
    if (sent.photos) throw new ClubError("This club has already shared its photos.");
    const leaders = await leadersOf(teamId);
    if (!leaders.length) throw new ClubError("This club doesn't currently have a leader.");
    const kind = `reminder:by-hand:${day}`;
    if (await prisma.clubEvent.findFirst({ where: { kind, teamId } })) throw new ClubError("This club has already received a reminder today.");
    const mail = photosPlease(f.title, `/clubs/${teamId}/fundraisers/${f.id}`, !!sent.feedback);
    await Promise.all(leaders.map((l) => sendMail({ to: l.email, subject: mail.subject, heading: mail.heading, body: mail.body, action: { label: mail.label, url: BRIDGE_URL + mail.path } })));
    // It counts as the second ask too, so the same email doesn't follow a day or two later.
    await prisma.clubEvent.createMany({ data: [kind, `reminder:${f.id}:photos`].map((kind) => ({ kind, actor: "staff", teamId })) });
    return { ok: `Sent to ${leaders.length === 1 ? leaders[0].name : `${leaders.length} leaders`}.` };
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
    if (p.waitingOn === "us") throw new ClubError("This club is waiting for your review.");
    if (p.stage === "with-advisor") {
      if (!t.state.advisorEmail) throw new ClubError("This club hasn't provided an advisor's email address.");
      if (!(await nudgeAdvisor({ teamId, name: t.state.name, advisorEmail: t.state.advisorEmail, fundraiserId: p.fundraiser?.id, title: p.fundraiser?.title }))) throw new ClubError("Their advisor has already received a reminder today.");
      return { ok: "Reminder sent to their advisor." };
    }
    if (!t.leaders.length) throw new ClubError("This club doesn't currently have a leader.");
    const kind = `reminder:by-hand:${day}`;
    if (await prisma.clubEvent.findFirst({ where: { kind, teamId } })) throw new ClubError("This club has already received a reminder today.");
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
    if (!(await readFresh("Teams History")).some((r) => r.id === participationId)) throw new ClubError("This club is no longer available.");
    await updateRecord("Teams History", participationId, { "Meeting Completed": done ? today() : null });
  });
}

/** Remember that you messaged a club yourself today, or undo it. It stops showing as stuck for a few days. */
export async function markContact(teamId: string, done: boolean): Promise<FormState> {
  return attempt(async () => {
    await requireStaff();
    if (!(await getClub(teamId))) throw new ClubError("This club is no longer available.");
    await log({ kind: done ? "contacted" : "contact_undone", actor: "staff", teamId });
  });
}

/** What a club reported also goes on its Team Fundraisers record, so Airtable's totals have it. A different amount someone typed there stays. */
async function keepReport(participationId: string, before: number, now: number) {
  const [pages, ours] = await Promise.all([readFresh("Team Fundraisers"), prisma.clubFundraiser.findMany({ where: { airtableId: { not: null } }, select: { airtableId: true } })]), here = new Set(ours.map((f) => f.airtableId));
  const mine = pages.filter((p) => !here.has(p.id) && links(p.fields["Teams History"]).includes(participationId)); if (mine.length !== 1) return;
  const typed = mine[0].fields["Money Collected"], was = typeof typed === "number" ? Math.round(typed * 100) : null;
  if ((was === null || (before > 0 && was === before)) && (was ?? 0) !== now) await updateRecord("Team Fundraisers", mine[0].id, { "Money Collected": now ? now / 100 : null });
}
/** What a club in a closing project told you, and what to do next. Uses the Airtable fields that are already there. */
export async function saveUpdate(participationId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    await requireStaff();
    const row = (await readFresh("Teams History")).find((r) => r.id === participationId), teamId = links(row?.fields.Team)[0], projectId = links(row?.fields.Project)[0];
    if (!row || !teamId || !projectId || !(await getClub(teamId))) throw new ClubError("This club is no longer available.");
    const date = field(form, "date", 10), on = field(form, "on", 10), next = field(form, "next", 300), raised = field(form, "raised", 12).replace(/[$,\s]/g, "");
    if ((date && !isDate(date)) || (on && !isDate(on))) throw new ClubError("Enter a valid date.");
    if (raised && !/^\d{1,6}(\.\d{1,2})?$/.test(raised)) throw new ClubError("Enter the amount as a number, such as 250 or 250.50.");
    if (next && !on) throw new ClubError("Choose a date for the next step.");
    const cents = raised ? Math.round(Number(raised) * 100) : 0, arrived = form.get("arrived") === "on", sent = arrived || form.get("sent") === "on";
    if (sent && !cents) throw new ClubError("Enter the amount raised first.");
    const change = { "Event Date": date || null, "Reported Cents": cents || null, "Funds Submitted": sent ? str(row.fields["Funds Submitted"]) || today() : null };
    if (Object.entries(change).some(([k, v]) => (row.fields[k] ?? null) !== v)) await updateRecord("Teams History", row.id, change);
    await keepReport(row.id, num(row.fields["Reported Cents"]), cents);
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
    if (!ids.length || ids.length > 200 || !ids.every((id) => known.has(id))) throw new ClubError("Please refresh the page and try again.");
    // Airtable allows five changes a second.
    for (let i = 0; i < ids.length; i += 4) {
      if (i) await new Promise((done) => setTimeout(done, 1000));
      await Promise.all(ids.slice(i, i + 4).map((id) => updateRecord("Recruitments", id, { "Distribution Date": sent ? today() : null, "Distribution Status": sent ? "Distributed" : "Not distributed" })));
    }
    return { ok: sent ? `Marked ${ids.length} as sent.` : "Marked as not sent." };
  });
}

async function find(id: string) { const f = await getFundraiser(id); if (!f) throw new ClubError("This fundraiser is no longer available."); return f; }

export async function review(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff(); const f = await find(id);
    if (field(form, "decision", 10) === "approve") await approve(f, by); else await requestChanges(f, field(form, "note", 1500));
    return { done: field(form, "decision", 10) === "approve" ? "Fundraiser approved." : "Changes requested." };
  });
}
export async function cancelLive(id: string): Promise<FormState> {
  return attempt(async () => { await requireStaff(); const f = await find(id); await (f.sharedEventId ? removeClub(f.id) : finishOne(f, "cancelled", "staff")); return { done: "Fundraiser cancelled." }; });
}

const COST_MOVES: Record<string, string[]> = { requested: ["approved", "declined"], approved: ["paid", "declined"], declined: ["approved"], paid: [] };
/** Record a decision. "Paid" means someone already paid it another way. */
export async function decideCost(costId: string, to: "approved" | "declined" | "paid"): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    const cost = await prisma.clubCost.findUnique({ where: { id: costId }, include: { fundraiser: true } });
    if (!cost || !COST_MOVES[cost.status]?.includes(to)) throw new ClubError("A decision has already been recorded. Please refresh the page.");
    const { count } = await prisma.clubCost.updateMany({ where: { id: costId, status: cost.status }, data: { status: to, decidedBy: by } });
    if (!count) throw new ClubError("A decision has already been recorded. Please refresh the page.");
    await log({ kind: "cost_decided", actor: "staff", teamId: cost.fundraiser.teamId, projectId: cost.fundraiser.projectId, fundraiserId: cost.fundraiserId });
    if (to !== "paid") await trySendMail({ to: cost.createdBy, subject: `${cost.label}: ${to === "approved" ? "approved" : "not approved"}`, heading: to === "approved" ? "Your expense has been approved" : "We're unable to cover this expense", body: [`${cost.label}, ${dollars(cost.amountCents)}.`, to === "approved" ? "We'll arrange payment directly with the venue or vendor, so please don't pay for it yourself." : "If you'd like to discuss other options, please reply to this email."], action: { label: "Open your fundraiser", url: `${BRIDGE_URL}/clubs/${cost.fundraiser.teamId}/fundraisers/${cost.fundraiserId}` } });
    return { done: { approved: "Expense approved. It's now on your list to pay.", declined: "Expense declined.", paid: "Expense marked as paid." }[to] };
  });
}

export async function checkBank(): Promise<FormState> {
  return attempt(async () => { await requireStaff(); const r = await refreshSettlements(); return { ok: r.checked ? `We checked ${r.checked} payments, and ${r.settled} more reached the bank.` : "All recorded payments have reached the bank." }; });
}

export async function saveIdea(key: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    if (!ideaByKey(key)) throw new ClubError("We couldn't find that idea.");
    const list = (name: string, max: number) => form.getAll(name).filter((v): v is string => typeof v === "string").slice(0, max);
    const data = { enabled: form.get("enabled") === "on", projectIds: list("projectIds", 20), schoolTypes: list("schoolTypes", 3).filter((s) => ["college", "high-school", "other"].includes(s)), note: field(form, "note", 400) || null, updatedBy: by };
    if (data.enabled && !data.schoolTypes.length) throw new ClubError("Select at least one school type, or turn the idea off.");
    await prisma.clubCatalogSetting.upsert({ where: { key }, create: { key, ...data }, update: data });
    return { ok: "Saved." };
  });
}
