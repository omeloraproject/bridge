import "server-only";
import { cache } from "react";
import { Prisma, type SharedEvent } from "@prisma/client";
import { trySendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { BRIDGE_URL } from "@/lib/urls";
import { leadersOf } from "./access";
import { clock, costsOf, isEmail, longDate, moneyFor, slugify, ticketsSold } from "./domain";
import { log, withLock } from "./db";
import { clubSpots, clubTrouble, eventProblems, goNoGo, isIn, JOIN_CLOSED, joinState, type EventFacts } from "./event-rules";
import { directMessage, position } from "./follow-up";
import { finish, getFundraiser, getProfile, isActivated, tellAdvisor, tellLeaders } from "./fundraisers";
import { findProject, participationsOf, today } from "./records";
import { POLICY } from "./policy";
import { checkAgreement, ClubError, joinProject, planOf } from "./registration";
import { dayOf, seasonOf } from "./reminders";

/** The idea key on a club's page for a shared event. It isn't in the catalog, so a club can't pick it by itself. */
const SHARED = "shared-event";

export const listEvents = () => prisma.sharedEvent.findMany({ orderBy: { eventDate: "desc" }, include: { fundraisers: { include: { payments: { include: { lines: true } }, costs: true } } } });
/** By its address or its ID. */
export const findEvent = cache((key: string) => prisma.sharedEvent.findFirst({ where: { OR: [{ slug: key }, { id: key }] } }));

/** Events a club can still join, the soonest first. */
export async function joinable(teamId: string): Promise<SharedEvent[]> {
  const day = today();
  const open = await prisma.sharedEvent.findMany({ where: { status: "open", eventDate: { gte: day } }, orderBy: { eventDate: "asc" }, include: { fundraisers: { select: { teamId: true, status: true } } } });
  return open.filter((e) => { const clubs = e.fundraisers.filter(isIn); return !clubs.some((f) => f.teamId === teamId) && joinState(e, clubs.length, day) === "open"; });
}

/** The event a new club is headed for: the one whose link it used, or one for a project it's in. Anyone who picked their own day keeps it. */
export async function firstEvent(teamId: string): Promise<SharedEvent | null> {
  const [plan, events, asked, joined] = await Promise.all([planOf(teamId), joinable(teamId), prisma.clubRegistration.findFirst({ where: { teamId, status: "approved", sharedEventId: { not: null } }, orderBy: { decidedAt: "desc" }, select: { sharedEventId: true } }), participationsOf(teamId)]);
  return events.find((e) => e.id === asked?.sharedEventId) ?? (plan?.date ? null : events.find((e) => joined.some((j) => e.projectIds.includes(j.project.id))) ?? null);
}

/** What the club picks from: the projects it's already raising money for, or all of the event's. */
export async function projectsFor(event: SharedEvent, teamId: string) {
  const [all, mine] = await Promise.all([Promise.all(event.projectIds.map(findProject)), participationsOf(teamId)]);
  const open = all.filter((p) => p !== null), joined = open.filter((p) => mine.some((m) => m.project.id === p.id));
  return joined.length === 1 ? joined : open;
}

// ── Staff ──

export async function saveEvent(id: string | null, facts: EventFacts, by: string): Promise<SharedEvent> {
  for (const p of facts.projectIds) if (!(await findProject(p))) throw new ClubError("Pick a project from the list.");
  if (!id) {
    const base = slugify(`${facts.title} ${longDate(facts.eventDate).split(", ")[1]}`) || "event";
    const taken = new Set((await prisma.sharedEvent.findMany({ select: { slug: true } })).map((e) => e.slug));
    const slug = [base, ...Array.from({ length: 50 }, (_, i) => `${base}-${i + 2}`)].find((s) => !taken.has(s))!;
    return prisma.sharedEvent.create({ data: { ...facts, slug, createdBy: by } });
  }
  const { saved, moved } = await withLock(`event:${id}`, async (tx) => {
    const before = await tx.sharedEvent.findUnique({ where: { id }, include: { fundraisers: { where: { status: { in: ["approved", "published"] } } } } });
    if (!before || !["draft", "open"].includes(before.status)) throw new ClubError("This event is over, so it can't be changed.");
    const clubs = before.fundraisers;
    if (before.status === "open") { const [first] = eventProblems(facts, today()); if (first) throw new ClubError(first); }
    if (clubs.length) {
      // Schools said yes to these, and Givebutter is already selling at this price.
      const fixed = (["title", "description", "buttonText", "eventDate", "ticketName", "priceCents", "ticketsPerClub", "ticketGoal", "cancellation", "waiverUrl"] as const).filter((k) => facts[k] !== before[k]);
      if (fixed.length) throw new ClubError("Clubs have joined, so the name, words, day, price and ticket numbers can't change. You can still change the time, the place, what the venue charges and your deadlines.");
      if (before.projectIds.some((p) => !facts.projectIds.includes(p) && clubs.some((c) => c.projectId === p))) throw new ClubError("A club is raising money for that project, so it has to stay.");
      if (facts.capacity !== null && facts.capacity < clubs.length * facts.ticketsPerClub) throw new ClubError(`${clubs.length} clubs can already sell ${clubs.length * facts.ticketsPerClub} tickets, so the place has to fit that many.`);
      await tx.clubFundraiser.updateMany({ where: { sharedEventId: id }, data: { unitCostCents: facts.costCents, advisorBy: facts.advisorBy } });
      await tx.clubFundraiser.updateMany({ where: { id: { in: clubs.map((c) => c.id) } }, data: { startTime: facts.startTime, endTime: facts.endTime, location: facts.location } });
    }
    return { saved: await tx.sharedEvent.update({ where: { id }, data: facts }), moved: facts.startTime !== before.startTime || facts.endTime !== before.endTime || facts.location !== before.location ? clubs : [] };
  });
  // The people who agreed to the old time and place have to hear about the new one.
  for (const f of moved) {
    const now = `It's now ${longDate(saved.eventDate)} at ${saved.location}, starting at ${clock(saved.startTime!)}.`, mail = { subject: `${saved.title} changed`, heading: "The time or place changed", label: "See the plan" };
    await tellLeaders(f, { ...mail, body: [now, "Tell your chaperone and everyone who bought a ticket from you."] });
    const advisor = (await getProfile(f.teamId))?.advisorEmail;
    if (advisor) await trySendMail({ to: advisor, subject: mail.subject, heading: mail.heading, body: [`${f.teamName} is part of ${saved.title}. ${now}`, "If that isn't okay with your school, you can stop the club from its page."], action: { label: mail.label, url: `${BRIDGE_URL}/clubs/${f.teamId}/fundraisers/${f.id}` } });
  }
  return saved;
}

export async function openEvent(id: string) {
  const e = await prisma.sharedEvent.findUnique({ where: { id } });
  if (!e || e.status !== "draft") throw new ClubError("This changed since you opened it. Refresh the page.");
  const [first] = eventProblems(e, today());
  if (first) throw new ClubError(first);
  for (const p of e.projectIds) { const project = await findProject(p); if (!project?.open) throw new ClubError(`${project?.name ?? "A project"} isn't taking clubs. Turn on Registration Open for it in Airtable first.`); }
  await prisma.sharedEvent.update({ where: { id }, data: { status: "open" } });
}

/**
 * Finish or cancel the event for every club. The event closes first, so nobody can join or publish while the pages close.
 * If Givebutter stops answering partway, doing it again picks up the ones that are left.
 */
export async function closeEvent(id: string, to: "ended" | "cancelled") {
  const e = await withLock(`event:${id}`, async (tx) => {
    const found = await tx.sharedEvent.findUnique({ where: { id } });
    if (!found || !["open", to].includes(found.status)) throw new ClubError("This changed since you opened it. Refresh the page.");
    return tx.sharedEvent.update({ where: { id }, data: { status: to } });
  });
  const pages = await prisma.clubFundraiser.findMany({ where: { sharedEventId: id, status: { in: ["approved", "published"] } }, select: { id: true } }), failed: string[] = [];
  for (const { id: page } of pages) {
    const f = await getFundraiser(page); if (!f) continue;
    // A page that never went live has nothing to finish.
    try { await finish(f, to === "ended" && f.status === "published" ? "ended" : "cancelled", "staff"); }
    catch (error) { console.error("[events] close", page, error); failed.push(f.teamName); continue; }
    if (to === "cancelled") await tellLeaders(f, { subject: `${e.title} is cancelled`, heading: `${e.title} is cancelled`, body: ["We're sorry. Your page is closed, so nobody else can pay.", f.payments.length ? "We'll refund everyone who bought a ticket. Please tell them it's off." : "Nobody had paid yet, so there's nothing to refund."], label: "Open your club's page" });
  }
  if (failed.length) throw new ClubError(`We couldn't close ${new Intl.ListFormat("en-US").format(failed)} just now. Press it again in a minute.`);
}

// ── Clubs ──

export async function joinEvent(input: { event: string; teamId: string; teamName: string; projectId: string; email: string; /** The leader's name, when they're too new to look up. */ name?: string; actor: "leader" | "staff" }) {
  const [e, profile] = await Promise.all([findEvent(input.event), getProfile(input.teamId)]);
  if (!e) throw new ClubError("That event isn't here anymore.");
  if (!isActivated(profile)) throw new ClubError("Finish setting up your club first.");
  if (profile!.advisorDecision === "no") throw new ClubError("Your advisor asked us to stop. Talk to them first.");
  const choices = await projectsFor(e, input.teamId), project = choices.length === 1 ? choices[0] : choices.find((p) => p.id === input.projectId);
  if (!project) throw new ClubError("Pick which project your club is raising money for.");
  const check = async (db: Prisma.TransactionClient) => {
    const now = await db.sharedEvent.findUniqueOrThrow({ where: { id: e.id }, include: { fundraisers: { where: { status: { not: "cancelled" } }, select: { id: true, teamId: true } } } });
    const mine = now.fundraisers.find((f) => f.teamId === input.teamId), state = joinState(now, now.fundraisers.length, today());
    if (!mine && state !== "open") throw new ClubError(JOIN_CLOSED[state]);
    return { now, mine };
  };
  // Look before joining the project, so a full event doesn't sign anyone up for it. Then look again with the door held.
  const early = (await check(prisma)).mine; if (early) return early.id;
  const participationId = await joinProject(input.teamId, project.id, input.actor);
  const leader = (await leadersOf(input.teamId)).find((l) => l.email === input.email);
  const made = await withLock(`event:${e.id}`, async (tx) => {
    const { now, mine } = await check(tx); if (mine) return { id: mine.id, fresh: null };
    const at = new Date();
    const f = await tx.clubFundraiser.create({ data: {
      teamId: input.teamId, teamName: input.teamName, projectId: project.id, projectName: project.name, participationId, ideaKey: SHARED, kind: "ticketed", sharedEventId: now.id, unitCostCents: now.costCents, advisorBy: now.advisorBy,
      title: now.title, description: [now.description.replaceAll("{project}", project.name), now.waiverUrl ? `Everyone coming needs to sign the venue's form first: ${now.waiverUrl}` : ""].filter(Boolean).join("\n\n"), buttonText: now.buttonText,
      eventDate: now.eventDate, startTime: now.startTime, endTime: now.endTime, location: now.location, cancellation: now.cancellation, goalCents: now.ticketGoal * now.priceCents, contactName: leader?.name ?? input.name ?? null, contactEmail: leader?.email ?? input.email, createdBy: input.email,
      // We wrote the page, so it doesn't need our review. The school's yes is all that's left.
      status: "approved", submittedAt: at, approvedAt: at, approvedBy: now.createdBy, items: { create: [{ name: now.ticketName, priceCents: now.priceCents, quantity: now.ticketsPerClub, sort: 0 }] },
    } });
    await log({ kind: "fundraiser_created", actor: input.actor, teamId: f.teamId, projectId: f.projectId, fundraiserId: f.id }, tx);
    return { id: f.id, fresh: f };
  });
  if (made.fresh) await tellAdvisor(made.fresh, true);
  return made.id;
}

/** What a club that hasn't used Bridge yet has to answer before it joins. Signing up from the event's link asks the same things. */
export async function activateForEvent(teamId: string, input: { schoolType: string; agreed: boolean; approval: string; email: string; actor: "leader" | "staff" }) {
  const before = await getProfile(teamId);
  if (isActivated(before)) return;
  const schoolType = before?.schoolType || input.schoolType;
  if (!["college", "high-school", "other"].includes(schoolType)) throw new ClubError("Pick your kind of school.");
  checkAgreement(input.agreed, input.approval);
  const values = { schoolType, schoolPermission: input.approval, activatedAt: before?.activatedAt ?? new Date(), policyVersion: POLICY.version, policyAcceptedAt: new Date(), policyAcceptedBy: input.email, ...(schoolType === "high-school" && !before?.advisorApproval ? { advisorApproval: "yes" } : {}) };
  await prisma.clubProfile.upsert({ where: { teamId }, create: { teamId, ...values }, update: values });
  if (!before?.activatedAt) await log({ kind: "club_activated", actor: input.actor, teamId });
}

/**
 * Who's coming with the club. A high school names its advisor, who also has to approve the page. Everyone else names the
 * person leading the group. Saving a different advisor starts their approval over.
 */
export async function addPerson(teamId: string, id: string, input: { name: string; email: string; phone: string }) {
  const [f, profile, leaders] = await Promise.all([prisma.clubFundraiser.findUnique({ where: { id } }), getProfile(teamId), leadersOf(teamId, { fresh: true })]);
  if (!f || f.teamId !== teamId || !f.sharedEventId || !["approved", "published"].includes(f.status)) throw new ClubError("That event isn't here anymore.");
  const person = checkChaperone({ chaperoneName: input.name, chaperonePhone: input.phone });
  if (profile?.schoolType !== "high-school") { await prisma.clubFundraiser.update({ where: { id }, data: person }); return; }
  const email = input.email.trim().toLowerCase();
  if (!isEmail(email)) throw new ClubError("Check your advisor's email.");
  if (leaders.some((l) => l.email === email)) throw new ClubError("That's a club leader's email. Your advisor has to be an adult at your school.");
  if (profile.advisorDecision === "no") throw new ClubError("Your advisor asked us to stop, so you can't change advisors yourself. Write to us.");
  if (f.status === "published" && email !== profile.advisorEmail) throw new ClubError("Your page is already live, so write to us to change advisors.");
  const same = email === profile.advisorEmail;
  await prisma.clubProfile.update({ where: { teamId }, data: { advisorName: person.chaperoneName, advisorEmail: email, /* We're emailing them now, so they've been asked. */ ...(profile.schoolPermission === "not-asked" ? { schoolPermission: "asking" } : {}), ...(same ? {} : { advisorDecision: null, advisorDecidedAt: null, advisorDecidedBy: null }) } });
  // The wait for their answer starts now, not when the club signed up.
  const saved = await prisma.clubFundraiser.update({ where: { id }, data: { ...person, ...(same ? {} : { submittedAt: new Date(), advisorOkAt: null, advisorOkBy: null }) } });
  if (!same) await tellAdvisor(saved, true);
}

function checkChaperone(c: { chaperoneName: string; chaperonePhone: string }) {
  if (c.chaperoneName.trim().length < 2) throw new ClubError("Add the name of the adult or leader who'll be with your group.");
  if (c.chaperonePhone.replace(/\D/g, "").length < 10) throw new ClubError("Add a phone number with its area code, so we can reach them that day.");
  return { chaperoneName: c.chaperoneName.trim().slice(0, 120), chaperonePhone: c.chaperonePhone.trim().slice(0, 40) };
}
/** Change who's coming with the group. The advisor said yes to the last person, so they hear about it. */
export async function changeChaperone(teamId: string, id: string, input: { chaperoneName: string; chaperonePhone: string }) {
  const f = await prisma.clubFundraiser.findUnique({ where: { id } });
  if (!f || f.teamId !== teamId || !f.sharedEventId) throw new ClubError("That event isn't here anymore.");
  const next = checkChaperone(input);
  await prisma.clubFundraiser.update({ where: { id }, data: next });
  const advisor = next.chaperoneName !== f.chaperoneName ? (await getProfile(teamId))?.advisorEmail : null;
  if (advisor) await trySendMail({ to: advisor, subject: `${f.teamName} has a new chaperone for ${f.title}`, heading: `${next.chaperoneName} is the chaperone now`, body: [`${f.teamName} changed who's going with its group to ${f.title}. It was ${f.chaperoneName}.`, "If that isn't okay with your school, you can stop the club from its page."], action: { label: "See the plan", url: `${BRIDGE_URL}/clubs/${teamId}/fundraisers/${id}` } });
}

// ── The event's own page ──

/** Everything staff need to run one event: the totals, each club's part, and the clubs that need a push. */
export async function eventBoard(e: SharedEvent, day: string) {
  const [pages, seasons] = await Promise.all([
    prisma.clubFundraiser.findMany({ where: { sharedEventId: e.id }, include: { payments: { include: { lines: true } }, costs: true } }), Promise.all(e.projectIds.map(seasonOf)),
  ]);
  const approvals = new Map((await prisma.clubProfile.findMany({ where: { teamId: { in: pages.map((f) => f.teamId) } }, select: { teamId: true, schoolPermission: true } })).map((p) => [p.teamId, p.schoolPermission]));
  const tracked = seasons.flatMap((s) => s?.clubs ?? []), inIt = pages.filter(isIn);
  const clubs = inIt.map((f) => {
    const t = tracked.find((x) => x.state.fundraisers.some((y) => y.id === f.id)), sold = ticketsSold(f.payments), money = moneyFor(f.payments, costsOf(f));
    const own = t?.state.fundraisers.find((y) => y.id === f.id), state = t && own ? { ...t.state, fundraisers: [own] } : null, p = state && position(state, day);
    const lastSale = dayOf(f.payments.filter((x) => x.refundedCents < x.grossCents).map((x) => x.paidAt).sort((a, b) => Number(b) - Number(a))[0]);
    const m = t && state && p ? directMessage(state, p, { first: t.leaders[0]?.name.split(" ")[0] ?? "", date: e.eventDate, months: "", welcomed: true }) : null;
    return { f, sold, money, lastSale, approval: approvals.get(f.teamId) ?? "asking", stage: p?.stage ?? null, trouble: p && own ? clubTrouble(p, own, lastSale, day) : "Its leader or project isn't in Airtable anymore", contactedOn: t?.contactedOn ?? null, message: m ? `${m.text} ${BRIDGE_URL}${m.path}` : "" };
  }).sort((a, b) => b.sold - a.sold || a.f.teamName.localeCompare(b.f.teamName));
  // Money from a page that was cancelled goes back to its buyers, so it isn't counted as raised.
  const payments = inIt.flatMap((f) => f.payments), sold = clubs.reduce((n, c) => n + c.sold, 0);
  return { clubs, sold, money: moneyFor(payments, inIt.flatMap(costsOf)), live: clubs.filter((c) => c.f.status === "published").length, spots: clubSpots(e, inIt.length), goNoGo: goNoGo(e, sold, day), left: pages.filter((f) => f.status === "cancelled").length,
    /** People to refund by hand in Givebutter. */ owed: pages.filter((f) => f.status === "cancelled").flatMap((f) => f.payments.filter((p) => p.refundedCents < p.grossCents).map((p) => ({ id: p.id, buyer: p.buyerName, club: f.teamName, cents: p.grossCents - p.refundedCents }))) };
}

/** Everyone with a ticket, from every club, for one list at the door. */
export async function doorList(eventId: string) {
  const pages = await prisma.clubFundraiser.findMany({ where: { sharedEventId: eventId, status: { not: "cancelled" } }, include: { payments: { include: { lines: true } } } });
  return pages.flatMap((f) => f.payments.filter((p) => p.refundedCents < p.grossCents).flatMap((p) => p.lines.filter((l) => l.itemId).map((l) => ({ id: l.id, name: p.buyerName, club: f.teamName, quantity: l.quantity, in: !!l.fulfilledAt }))))
    .sort((a, b) => a.name.localeCompare(b.name));
}
export async function checkIn(eventId: string, lineId: string, here: boolean, by: string) {
  await prisma.clubOrderLine.updateMany({ where: { id: lineId, payment: { fundraiser: { sharedEventId: eventId } } }, data: here ? { fulfilledAt: new Date(), fulfilledBy: by } : { fulfilledAt: null, fulfilledBy: null } });
}
