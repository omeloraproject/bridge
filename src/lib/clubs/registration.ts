import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { ClubRegistration, Prisma } from "@prisma/client";
import { createRecord, escapeFormulaString, listAllRecords, updateRecord } from "@/lib/airtable/client";
import { getPersonByEmailDirect, TEAM_LEADER } from "@/lib/airtable/people";
import { isLeaderRole } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { tellStaff, trySendMail } from "@/lib/mail";
import { BRIDGE_URL, groupChat } from "@/lib/urls";
import { leadersOf } from "./access";
import { available, ideaByKey, type SchoolType } from "./catalog";
import { daysText, inDays, openDays, whenText } from "./commit";
import { log, withLock } from "./db";
import { clock, isEmail, longDate } from "./domain";
import { POLICY } from "./policy";
import { clubFromInvite, findProject, getClub, HIDDEN_TEAM, isRecordId, links, readFresh, str, today, type Fields } from "./records";

/** A problem the person can fix. The message is shown as is. */
export class ClubError extends Error {}

const clean = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const SCHOOLS = ["college", "high-school", "other"], PAYMENTS = ["yes", "asking", "no"];
const same = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const MAX_LEADERS = 5;

/** Save the form. Returns what to do next. Nobody is added to a club until the email is proven. */
/** What every club joining a shared event has to answer. */
export function checkAgreement(agreed: boolean, approval: string) {
  if (!agreed) throw new ClubError("Check the box to agree that every purchase is made online through Omelora.");
  if (!["yes", "asking", "not-asked"].includes(approval)) throw new ClubError("Tell us if your club has approval to take part.");
}
export async function startRegistration(form: FormData): Promise<{ registrationId: string; email: string } | "not-eligible"> {
  // A shared event asks for a yes to paying online, and tracks the school's approval instead.
  const shared = !!clean(form.get("event"), 40), onlinePayments = clean(form.get(shared ? "schoolApproval" : "onlinePayments"), 10);
  if (shared) checkAgreement(form.get("agreeOnline") === "yes", onlinePayments);
  else if (!PAYMENTS.includes(onlinePayments)) throw new ClubError("Tell us if your school allows online payments.");
  const project = clean(form.get("project"), 40) ? await findProject(clean(form.get("project"), 40)) : null;
  if (onlinePayments === "no") {
    // Counted, but we keep nothing about the person.
    await log({ kind: "policy_declined", actor: "leader", projectId: project?.id });
    return "not-eligible";
  }
  if (project && !project.open) throw new ClubError("Sign-ups for this project have closed. You can still register your club for the next one.");

  const invite = await clubFromInvite(clean(form.get("invite"), 20));
  const picked = clean(form.get("teamId"), 20);
  const club = invite?.club ?? (isRecordId(picked) ? await getClub(picked) : null);
  const data = {
    name: clean(form.get("name"), 120), email: clean(form.get("email"), 200).toLowerCase(), position: clean(form.get("position"), 80),
    clubName: club?.name ?? clean(form.get("clubName"), 160), schoolName: clean(form.get("schoolName"), 160),
    schoolType: clean(form.get("schoolType"), 20), location: clean(form.get("location"), 160) || club?.location || "", source: clean(form.get("source"), 80) || null,
  };
  if (!data.name) throw new ClubError("Add your name.");
  if (!isEmail(data.email)) throw new ClubError("Check your email address.");
  if (!data.position) throw new ClubError("Add your role in the club.");
  if (!data.clubName) throw new ClubError("Add your club's name.");
  if (!data.schoolName) throw new ClubError("Add your school's name.");
  if (!SCHOOLS.includes(data.schoolType)) throw new ClubError("Pick your kind of school.");
  if (!data.location) throw new ClubError("Add your city and state.");

  // Their first idea and date. They can say they haven't picked yet, but a date we can't use is a mistake to fix now.
  // Someone who came from a shared event's link already has a day: the event's.
  const event = clean(form.get("event"), 40) ? await prisma.sharedEvent.findFirst({ where: { id: clean(form.get("event"), 40), status: "open" } }) : null;
  if (shared && !event) throw new ClubError("Sign-ups for that event have closed.");
  if (event && !event.projectIds.includes(project?.id ?? "")) throw new ClubError("Pick which project your club is raising money for.");
  const days = project && !event ? openDays(project, today()) : [], undecided = form.get("undecided") === "yes", plannedDate = undecided ? "" : clean(form.get("plannedDate"), 10), ideaKey = clean(form.get("ideaKey"), 40);
  if (days.length && !undecided && !inDays(plannedDate, days)) throw new ClubError(`Pick a day from ${daysText(days)}, or tell us you haven't picked yet.`);
  const fits = project && ideaByKey(ideaKey) && available(await prisma.clubCatalogSetting.findMany(), project.id, data.schoolType as SchoolType).some((i) => i.key === ideaKey);

  // Trying again from the same address continues the same sign-up instead of starting another.
  const before = await prisma.clubRegistration.findFirst({ where: { email: data.email, status: "unverified", createdAt: { gt: new Date(Date.now() - 7 * 86400_000) } }, orderBy: { createdAt: "desc" } });
  const values = { ...data, ideaKey: fits ? ideaKey : null, plannedDate: days.length && plannedDate ? plannedDate : null, onlinePayments, inGroupChat: form.get("inGroupChat") === "yes", teamId: club?.id ?? null, sharedEventId: event?.id ?? null, advisorPlan: event && data.schoolType === "high-school" ? form.get("advisorPlan") === "yes" ? "yes" : "unsure" : null, projectId: project?.id ?? null, inviteId: invite?.recruitmentId ?? null };
  const saved = before ? await prisma.clubRegistration.update({ where: { id: before.id }, data: values }) : await prisma.clubRegistration.create({ data: values });
  if (!before) await log({ kind: "registration_started", actor: "leader", registrationId: saved.id, projectId: project?.id });
  return { registrationId: saved.id, email: data.email };
}

/** One line about the day they picked, for emails. Nothing if they haven't. */
const planned = (r: ClubRegistration, then: string) => {
  const idea = r.ideaKey ? ideaByKey(r.ideaKey) : null;
  return r.plannedDate ? [`Your plan: ${idea ? idea.name : "a fundraiser"} ${whenText(idea?.kind ?? "", r.plannedDate)}.${then}`] : [];
};
/** What the club's own leader picked at sign-up, for its first page. */
export const planOf = async (teamId: string, projectId?: string) => {
  const r = await prisma.clubRegistration.findFirst({ where: { teamId, status: "approved", plannedDate: { not: null }, ...(projectId ? { projectId } : {}) }, orderBy: { decidedAt: "desc" }, select: { ideaKey: true, plannedDate: true, projectId: true } });
  return r ? { idea: r.ideaKey, date: r.plannedDate, projectId: r.projectId } : null;
};

/** The email is proven. Save the application, and let the club in if its own invite link was used. Safe to repeat. */
export async function finishRegistration(id: string, email: string): Promise<ClubRegistration | null> {
  const result = await withLock(`registration:${id}`, async (tx) => {
    const r = await tx.clubRegistration.findUnique({ where: { id } });
    if (!r || r.email !== email) return null;
    if (r.status !== "unverified") return { r, first: false };
    const key = "application:" + createHash("sha256").update(JSON.stringify([r.projectId ?? "", r.teamId ?? same(`${r.clubName}|${r.location}`), r.email])).digest("hex");
    const existing = await listAllRecords<Fields>("Recruitments", { filterByFormula: `{Key}='${escapeFormulaString(key)}'` });
    const recruitment = existing[0] ?? await createRecord("Recruitments", {
      Key: key, "Club Name": r.clubName, "Club Location": r.location, "Applicant Name": r.name, "Applicant Email": r.email,
      "Recruitment Status": "Pending review", "Submitted Date": today(),
      ...(r.projectId ? { Project: [r.projectId] } : {}), ...(r.teamId ? { Team: [r.teamId] } : {}), ...(r.inviteId ? { Prospect: [r.inviteId] } : {}),
    });
    const next = await tx.clubRegistration.update({ where: { id }, data: { status: "pending", verifiedAt: new Date(), recruitmentId: recruitment.id } });
    await log({ kind: "registration_verified", actor: "leader", registrationId: id, projectId: r.projectId, teamId: r.teamId }, tx);
    return { r: next, first: true };
  });
  if (!result) return null;
  // An invite only opens the door for a club's first leader. After that, leaders invite each other.
  if (result.first && result.r.inviteId && result.r.teamId && !(await leadersOf(result.r.teamId, { fresh: true })).length) {
    try { return await approveRegistration(id, { teamId: result.r.teamId, by: "invite link", actor: "system" }); }
    catch (error) { console.error("[clubs] couldn't let an invited club in by itself", id, error); }
  }
  const event = result.first && result.r.sharedEventId ? await prisma.sharedEvent.findUnique({ where: { id: result.r.sharedEventId } }) : null;
  if (event) await trySendMail({
    to: result.r.email, subject: `${result.r.clubName} signed up for ${event.title}`, heading: `Thanks, ${result.r.name.split(" ")[0]}. You're signed up.`,
    body: [`We're looking over ${result.r.clubName} now, and we'll email you when you're in. Save the day: ${longDate(event.eventDate)}.`, ...(result.r.schoolType === "high-school" ? [`You'll need an advisor's name and email by ${longDate(event.advisorBy)}. Not sure who to ask? Reply to this email and we'll help.`] : []), ...(await chatLine(result.r))],
    action: { label: "See where it stands", url: `${BRIDGE_URL}/clubs` },
  });
  else if (result.first) await trySendMail({
    to: result.r.email, subject: `We got ${result.r.clubName}'s registration`, heading: `Thanks, ${result.r.name.split(" ")[0]}. You're registered.`,
    body: [`We're looking over ${result.r.clubName} now. We'll email you when it's ready, usually within two days.`, ...planned(result.r, result.r.schoolType === "high-school" ? " Ask your advisor about it now, so you're not waiting on them later." : " Check that it works for your club while you wait."), "Everything for your club lives in Bridge, our site for planning fundraisers. You sign in with this email address."],
    action: { label: "See where it stands", url: `${BRIDGE_URL}/clubs` },
  });
  if (result.first) await tellStaff({ subject: `New club: ${result.r.clubName}`, heading: `${result.r.clubName} wants to join`, body: [`${result.r.name}, ${result.r.position}, ${result.r.schoolName}`], action: { label: "Review it", url: `${BRIDGE_URL}/admin/clubs` } });
  return result.r;
}

/** The group chat's link, for an email. It only opens on a phone, where the email usually is too. */
async function chatLine(r: Pick<ClubRegistration, "schoolType" | "projectId">) {
  const url = groupChat(r.schoolType, r.projectId ? (await findProject(r.projectId))?.chatUrl : "");
  return url ? [`Join our Instagram group chat from your phone: ${url}`] : [];
}

/** Let someone in as a leader: of a club we have (`teamId`) or a new one. Every step checks for its own earlier work. */
export async function approveRegistration(id: string, input: { teamId: string | "new"; by: string; actor: "staff" | "system"; endOthers?: boolean }) {
  const saved = await withLock("clubs:admit", async (tx) => {
    const r = await tx.clubRegistration.findUnique({ where: { id } });
    if (!r) throw new ClubError("That sign-up isn't here anymore.");
    if (r.status === "approved") return { r, first: false };
    if (!["pending", "declined"].includes(r.status)) throw new ClubError("This person hasn't confirmed their email yet.");

    const teams = await readFresh("Teams");
    let team = input.teamId === "new" ? undefined : teams.find((t) => t.id === input.teamId);
    if (input.teamId === "new") {
      const marker = `Created from Bridge registration: ${r.id}`;
      team = teams.find((t) => str(t.fields.Notes) === marker);
      if (!team && teams.some((t) => same(str(t.fields["Team Name"])) === same(r.clubName))) throw new ClubError("We already have a club with this name. Pick it instead, or rename this one.");
      team ??= { createdTime: "", ...await createRecord("Teams", { "Team Name": r.clubName, Status: "Approved", Notes: marker }) };
    }
    if (!team || HIDDEN_TEAM.includes(str(team.fields.Status))) throw new ClubError("Pick a club first.");

    await admitLeader({ name: r.name, email: r.email, teamId: team.id, projectId: r.projectId, evidence: `Bridge registration ${r.id}; approved by ${input.by}; ${today()}`, endOthers: input.endOthers });
    if (r.recruitmentId) await updateRecord("Recruitments", r.recruitmentId, { Team: [team.id], "Recruitment Status": "Approved" });
    // Signing up for a shared event covers everything its setup would ask.
    const ready = r.sharedEventId ? { activatedAt: new Date(), policyVersion: POLICY.version, policyAcceptedAt: r.verifiedAt ?? new Date(), policyAcceptedBy: r.email, ...(r.schoolType === "high-school" ? { advisorApproval: "yes" } : {}) } : {};
    const known = await tx.clubProfile.findUnique({ where: { teamId: team.id } });
    await tx.clubProfile.upsert({ where: { teamId: team.id }, create: { teamId: team.id, schoolType: r.schoolType, schoolPermission: r.onlinePayments === "no" ? "asking" : r.onlinePayments, ...ready }, update: { schoolType: r.schoolType, ...(known?.activatedAt && known.policyVersion === POLICY.version ? {} : ready), ...(r.sharedEventId && r.onlinePayments === "yes" ? { schoolPermission: "yes" } : {}) } });
    const next = await tx.clubRegistration.update({ where: { id }, data: { status: "approved", teamId: team.id, decidedAt: new Date(), decidedBy: input.by, note: null } });
    await log({ kind: "registration_approved", actor: input.actor, registrationId: id, teamId: team.id, projectId: r.projectId }, tx);
    return { r: next, first: true };
  });
  const event = saved.first && saved.r.sharedEventId ? await prisma.sharedEvent.findUnique({ where: { id: saved.r.sharedEventId } }) : null;
  if (event) {
    // Straight into the event, so nobody has to come back just to press Join. If it filled up or closed, they get the usual email instead.
    try {
      const { joinEvent } = await import("./events"), team = (await getClub(saved.r.teamId!))?.name ?? saved.r.clubName;
      const page = await joinEvent({ event: event.id, teamId: saved.r.teamId!, teamName: team, projectId: saved.r.projectId ?? "", email: saved.r.email, name: saved.r.name, actor: "staff" });
      const person = saved.r.schoolType === "high-school" ? `Next, add your advisor's name and email by ${longDate(event.advisorBy)}. They approve your page and come with your group.` : `Next, open your page, then tell us who's leading your group by ${longDate(event.advisorBy)}.`;
      await trySendMail({
        to: saved.r.email, subject: `${team} is in for ${event.title}`, heading: `${team} is in`,
        body: [`Your spot is saved for ${event.title} on ${longDate(event.eventDate)}${event.startTime ? ` at ${clock(event.startTime)}` : ""}, ${event.location}. We book the place and make your page and posters. You sell tickets and bring your people.`, person, "Not sure who to ask? Reply to this email and we'll help.", ...(await chatLine(saved.r))],
        action: { label: "See your list", url: `${BRIDGE_URL}/clubs/${saved.r.teamId}/fundraisers/${page}` },
      });
      return saved.r;
    } catch (error) { console.error("[clubs] couldn't join the event at sign-up", id, error); }
  }
  const bookingUrl = saved.first && saved.r.projectId ? (await findProject(saved.r.projectId))?.bookingUrl : "";
  if (saved.first) await trySendMail({
    to: saved.r.email, subject: `${saved.r.clubName} is in`, heading: `${saved.r.clubName} is in`,
    body: [`Your club now has its own workspace in Bridge, our site for planning fundraisers. Next, tell us a little about your school, then ${event ? `join ${event.title}` : saved.r.ideaKey && saved.r.plannedDate ? "check your page and send it to us" : "pick a fundraiser and a day"}. It takes a few minutes.`, ...planned(saved.r, " It counts once you send us the page" + (saved.r.schoolType === "high-school" ? " and your advisor says yes." : ".")), ...(bookingUrl ? [`Want to plan it together? Book a short call: ${bookingUrl}`] : [])],
    action: { label: "Open your workspace", url: `${BRIDGE_URL}/clubs/${saved.r.teamId}` },
  });
  return saved.r;
}

export async function declineRegistration(id: string, note: string, by: string) {
  const r = await prisma.clubRegistration.findUnique({ where: { id } });
  if (!r || r.status !== "pending") throw new ClubError("This sign-up was already decided.");
  if (r.recruitmentId) await updateRecord("Recruitments", r.recruitmentId, { "Recruitment Status": "Rejected" });
  await prisma.clubRegistration.update({ where: { id }, data: { status: "declined", note: note || null, decidedAt: new Date(), decidedBy: by } });
  await log({ kind: "registration_declined", actor: "staff", registrationId: id, teamId: r.teamId });
  await trySendMail({ to: r.email, subject: `About ${r.clubName}'s sign-up`, heading: "We couldn't add your club yet", body: [note || "We couldn't confirm the details of your club.", "If something changed or we got it wrong, reply to this email."] });
}

/** Write a leader into Airtable. Call it while holding the "clubs:admit" lock. */
async function admitLeader({ name, email, teamId, projectId, evidence, endOthers }: { name: string; email: string; teamId: string; projectId: string | null; evidence: string; endOthers?: boolean }) {
  const now = today();
  const [captains, leaders] = await Promise.all([readFresh("Captains"), leadersOf(teamId, { fresh: true })]);
  const matches = captains.filter((c) => str(c.fields.Email).toLowerCase() === email);
  if (matches.length > 1) throw new ClubError("Airtable has this person twice in Captains. Merge them, then try again.");
  const others = leaders.filter((l) => l.email !== email);
  if (!endOthers && !leaders.some((l) => l.email === email) && others.length >= MAX_LEADERS) throw new ClubError(`A club can have ${MAX_LEADERS} leaders. Remove one first.`);

  const captain = matches[0] ?? await createRecord("Captains", { Name: name, Email: email, "Identity Key": `email:${email}` });
  const participationId = projectId ? await ensureParticipation(teamId, projectId) : null;
  if (!leaders.some((l) => l.email === email)) {
    await createRecord("Captains History", {
      Key: JSON.stringify([participationId ?? teamId, captain.id, now]), Captain: [captain.id], Team: [teamId], ...(participationId ? { Participation: [participationId] } : {}),
      "Start Date": now, "Access Status": "approved", Evidence: evidence,
    });
  }
  if (endOthers) for (const l of others) await endTerms(l.termIds, evidence);
  if (process.env.LEADER_STINTS === "1") await recordStint({ name, email, teamId, now });
}

/** End a leader's time. The record stays, so the club's history is intact. */
export async function endTerms(termIds: string[], reason: string) {
  const terms = await readFresh("Captains History");
  for (const id of termIds) {
    const evidence = [str(terms.find((t) => t.id === id)?.fields.Evidence), `Ended: ${reason}`].filter(Boolean).join("; ");
    await updateRecord("Captains History", id, { "End Date": today(), Evidence: evidence });
  }
}

/**
 * Record leading a club as a stint in People History. Off until the "Team Leader" role and Team link exist in
 * Airtable (scripts/setup-club-fields.mjs). Directors keep their own role: a new stint would replace it as the latest.
 */
async function recordStint({ name, email, teamId, now }: { name: string; email: string; teamId: string; now: string }) {
  const person = await getPersonByEmailDirect(email);
  if (isLeaderRole(person?.role)) return;
  const [first, ...rest] = name.split(" ");
  const personId = person?.id ?? (await createRecord("People", { "First Name": first, "Last Name": rest.join(" "), Email: email })).id;
  const stints = await listAllRecords<Fields>("People History", { filterByFormula: `{Role}='${TEAM_LEADER}'` });
  if (stints.some((s) => links(s.fields["Linked Person"]).includes(personId) && links(s.fields.Team).includes(teamId) && !str(s.fields["End Date"]))) return;
  await createRecord("People History", { "Linked Person": [personId], Role: TEAM_LEADER, Team: [teamId], "Start Date": now });
}

/** One Teams History row for each club and project. Uses the same key as Phase 1, so nobody joins twice. */
async function ensureParticipation(teamId: string, projectId: string) {
  const rows = await readFresh("Teams History");
  const key = JSON.stringify([projectId, teamId]);
  const found = rows.find((r) => str(r.fields.Key) === key || (links(r.fields.Team).includes(teamId) && links(r.fields.Project).includes(projectId)));
  return found?.id ?? (await createRecord("Teams History", { Key: key, Team: [teamId], Project: [projectId], Stage: "Registered", "Registered Date": today() })).id;
}

/** A club already in Bridge joins another project. No new registration. */
export async function joinProject(teamId: string, projectId: string, actor: "leader" | "staff") {
  const project = await findProject(projectId);
  if (!project?.open) throw new ClubError("Sign-ups for this project have closed.");
  return withLock("clubs:admit", async (tx) => {
    const before = (await readFresh("Teams History")).some((r) => links(r.fields.Team).includes(teamId) && links(r.fields.Project).includes(project.id));
    const id = await ensureParticipation(teamId, project.id);
    if (!before) await log({ kind: "project_joined", actor, teamId, projectId: project.id }, tx);
    return id;
  });
}

// ── Leaders inviting leaders ──
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const INVITE_DAYS = 14;

export async function inviteLeader(input: { teamId: string; teamName: string; email: string; invitedBy: string; actor: "leader" | "staff"; replaces?: string[] }) {
  const email = input.email.trim().toLowerCase();
  if (!isEmail(email)) throw new ClubError("Check the email address.");
  const leaders = await leadersOf(input.teamId, { fresh: true });
  if (leaders.some((l) => l.email === email)) throw new ClubError("They're already a leader of this club.");
  const open = await prisma.clubInvite.findMany({ where: { teamId: input.teamId, usedAt: null, expiresAt: { gt: new Date() }, email: { not: email } } });
  if (!input.replaces?.length && leaders.length + open.length >= MAX_LEADERS) throw new ClubError(`A club can have ${MAX_LEADERS} leaders, counting open invites. Remove one first.`);
  const token = randomBytes(32).toString("base64url");
  // A new invite replaces the old one, so only the latest link works.
  await prisma.clubInvite.deleteMany({ where: { teamId: input.teamId, email, usedAt: null } });
  await prisma.clubInvite.create({ data: { id: hash(token), teamId: input.teamId, teamName: input.teamName, email, invitedBy: input.invitedBy, replaces: input.replaces?.length ? JSON.stringify(input.replaces) : null, expiresAt: new Date(Date.now() + INVITE_DAYS * 86400_000) } });
  await log({ kind: "leader_invited", actor: input.actor, teamId: input.teamId });
  const url = `${BRIDGE_URL}/invite/${token}`;
  await trySendMail({ to: email, subject: `Lead ${input.teamName} with us`, heading: `You're invited to lead ${input.teamName}`, body: [`${input.invitedBy} added you as a leader. You'll be able to plan fundraisers, share them, and see what your club raises.`, `This invite is for ${email} and works for ${INVITE_DAYS} days.`], action: { label: "Accept the invite", url } });
  return url;
}

export async function readInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const invite = await prisma.clubInvite.findUnique({ where: { id: hash(token) } });
  return invite && { ...invite, state: invite.usedAt ? "used" as const : invite.expiresAt < new Date() ? "expired" as const : "open" as const };
}

export async function acceptInvite(token: string, email: string, name: string) {
  return withLock("clubs:admit", async (tx: Prisma.TransactionClient) => {
    const invite = await tx.clubInvite.findUnique({ where: { id: hash(token) } });
    if (!invite || invite.email !== email) throw new ClubError("This invite is for a different email address.");
    if (invite.usedAt) return invite.teamId;
    if (invite.expiresAt < new Date()) throw new ClubError("This invite has expired. Ask for a new one.");
    if (!name.trim()) throw new ClubError("Add your name.");
    if (!(await getClub(invite.teamId))) throw new ClubError("This club isn't active anymore.");
    const replaces: string[] = invite.replaces ? JSON.parse(invite.replaces) : [];
    // Make room first, so handing over a full club works.
    if (replaces.length) await endTerms(replaces, `handed over to ${email}`);
    await admitLeader({ name: name.trim().slice(0, 120), email, teamId: invite.teamId, projectId: null, evidence: `Invited by ${invite.invitedBy}; ${today()}` });
    await tx.clubInvite.update({ where: { id: invite.id }, data: { usedAt: new Date() } });
    await log({ kind: "leader_joined", actor: "leader", teamId: invite.teamId }, tx);
    return invite.teamId;
  });
}
