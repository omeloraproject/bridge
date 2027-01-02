import "server-only";
import { cache } from "react";
import type { ClubEvent } from "@prisma/client";
import { sendMail, tellStaff } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { BRIDGE_URL } from "@/lib/urls";
import { memberships } from "./access";
import { clock, ticketsSold, type Kind } from "./domain";
import { collectedBy } from "./event-rules";
import { commitment, daysFor, roundsFor, type Commitment } from "./commit";
import { addDays, CHECK_BACK, daysBetween, due, isStuck, position, THANKS_FOR, type ClubState, type FundraiserState, type Position, type Reminder } from "./follow-up";
import { advisorChecks, listEveryFundraiser, summary, type Listed } from "./fundraisers";
import { findProject, links, openProjects, read, str, today as realToday, clubsNamed } from "./records";

const PREFIX = "reminder:";
/** Test copies can pretend it's another day. The live site can't. */
export const pretendToday = (day: string | null) => (day && process.env.SANDBOX === "1" && process.env.NODE_ENV !== "production" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : realToday());
export const dayOf = (at: Date | null | undefined) => (at ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(at) : null);

export type Tracked = {
  state: ClubState; leaders: { name: string; email: string }[]; advisorName: string | null; inChat: boolean; calledOn: string; /** The last day someone messaged them by hand. */ contactedOn: string | null; participationId: string;
  reminders: { key: string; on: string }[]; collectedCents: number;
  /** Signed up in Bridge. Clubs that only used the older site don't get emails about a workspace they never opened. */ inBridge: boolean;
  /** What it still needs to be committed, and how many of its fundraisers are. */ commitment: Commitment;
};
export type Season = { project: Awaited<ReturnType<typeof openProjects>>[number]; clubs: Tracked[]; pending: number; reported: number };

/** Undoing takes back the latest one. */
export const lastContact = (events: ClubEvent[]) => dayOf(events.filter((e) => e.kind === "contacted" || e.kind === "contact_undone").reduce<Date[]>((all, e) => (e.kind === "contacted" ? [...all, e.at] : all.slice(0, -1)), []).pop());
/** Stuck, and nobody has messaged it in the last few days. */
export const needsHelp = (t: Tracked, p: Position, day: string) => isStuck(p, day) && (p.waitingOn === "us" || !t.contactedOn || daysBetween(t.contactedOn, day) >= CHECK_BACK);
/** How many fundraisers we're aiming for. */
export const targetFor = (project: Season["project"]) => roundsFor(project).reduce((n, r) => n + r.target, 0) || project.clubTarget || 100;

/** A saved fundraiser, as the reminder and commitment rules see it. */
export const fundraiserState = (f: Listed, changesOn: string | null = null): FundraiserState => ({
  id: f.id, title: f.title, kind: f.kind as Kind, status: f.status, paused: !!f.pausedAt, createdOn: dayOf(f.createdAt)!, submittedOn: dayOf(f.submittedAt), approvedOn: dayOf(f.approvedAt), publishedOn: dayOf(f.publishedAt), endedOn: dayOf(f.endedAt),
  changesOn, eventDate: f.eventDate, orderDeadline: f.orderDeadline, advisorOkOn: dayOf(f.advisorOkAt),
  ...(f.sharedEventId ? { event: { sold: ticketsSold(f.payments), goal: Math.round(f.goalCents / (f.items[0]?.priceCents || 1)), where: [f.location, f.startTime && clock(f.startTime)].filter(Boolean).join(" at "), advisorBy: f.advisorBy ?? undefined, named: !!f.chaperonePhone } } : {}),
  collectedCents: summary(f).money.collected, goalCents: f.goalCents, payments: f.payments.filter((x) => x.refundedCents < x.grossCents).length, unfulfilled: f.kind === "product" ? summary(f).unfulfilled : 0,
});

/** Every club in the open project, with all that's known about where it stands. */
export const season = cache(async (): Promise<Season | null> => { const main = (await openProjects())[0]; return main ? seasonOf(main.id) : null; });
/** The same for any project, whether or not it's taking new clubs. Shared events use this. */
export const seasonOf = cache(async (projectId: string): Promise<Season | null> => {
  const project = await findProject(projectId);
  if (!project) return null;
  const inIt = async () => { const rows = (await read("Teams History")).filter((h) => links(h.fields.Project).includes(project.id) && !str(h.fields.Cancelled)); return [rows, await clubsNamed(rows.flatMap((h) => links(h.fields.Team)))] as const; };
  const [[rows, clubs], people, profiles, fundraisers, registrations, events] = await Promise.all([
    inIt(), memberships(), prisma.clubProfile.findMany(), listEveryFundraiser(project.id),
    prisma.clubRegistration.findMany({ where: { status: { in: ["pending", "approved"] } }, select: { status: true, teamId: true, projectId: true, inGroupChat: true, ideaKey: true, plannedDate: true }, orderBy: { createdAt: "desc" } }),
    prisma.clubEvent.findMany({ where: { OR: [{ kind: { startsWith: PREFIX } }, { kind: { in: ["reminders_off", "reminders_on", "fundraiser_changes", "photos_sent", "feedback_sent", "contacted", "contact_undone"] } }] }, orderBy: { at: "asc" } }),
  ]);
  const byTeam = new Map<string, ClubEvent[]>();
  for (const e of events) if (e.teamId) byTeam.set(e.teamId, [...(byTeam.get(e.teamId) ?? []), e]);
  const days = daysFor(project);
  const tracked = rows.flatMap((row): Tracked[] => {
    const club = clubs.find((c) => c.id === links(row.fields.Team)[0]);
    if (!club) return [];
    const p = profiles.find((x) => x.teamId === club.id) ?? null, mine = fundraisers.filter((f) => f.teamId === club.id), own = byTeam.get(club.id) ?? [];
    const leaders = [...new Map(people.filter((m) => m.teamId === club.id && m.as === "leader").map((m) => [m.email, { name: m.name, email: m.email }])).values()];
    const signUp = registrations.find((r) => r.teamId === club.id && r.projectId === project.id && r.status === "approved" && r.plannedDate);
    const plan = signUp ? { idea: signUp.ideaKey, date: signUp.plannedDate } : null;
    const t: Omit<Tracked, "commitment"> = {
      leaders,
      advisorName: p?.advisorName ?? null, inChat: registrations.some((r) => r.teamId === club.id && r.inGroupChat), calledOn: str(row.fields["Meeting Completed"]), contactedOn: lastContact(own), participationId: row.id,
      reminders: own.filter((e) => e.kind.startsWith(PREFIX)).map((e) => ({ key: e.kind.slice(PREFIX.length), on: dayOf(e.at)! })),
      collectedCents: collectedBy(mine), inBridge: !!p,
      state: {
        teamId: club.id, name: club.name, projectEnd: project.end, highSchool: p?.schoolType === "high-school", advisorEmail: p?.advisorEmail ?? null, advisorDecision: p?.advisorDecision ?? null,
        advisorDecidedOn: dayOf(p?.advisorDecidedAt), older: Number(row.fields["Reported Cents"]) > 0 && !mine.length, advisorChecks: !!advisorChecks(p), schoolOk: p?.schoolPermission === "yes", joinedOn: str(row.fields["Registered Date"]) || project.start, activatedOn: dayOf(p?.activatedAt),
        remindersOff: own.filter((e) => e.kind === "reminders_off" || e.kind === "reminders_on").pop()?.kind === "reminders_off",
        fundraisers: mine.map((f) => ({ ...fundraiserState(f, dayOf(own.filter((e) => e.kind === "fundraiser_changes" && e.fundraiserId === f.id).pop()?.at)), photosSent: own.some((e) => e.kind === "photos_sent" && e.fundraiserId === f.id), feedbackSent: own.some((e) => e.kind === "feedback_sent" && e.fundraiserId === f.id) })),
      },
    };
    return [{ ...t, commitment: commitment(t.state, leaders.length, days, plan) }];
  });
  const reported = tracked.filter((t) => t.state.older).length;
  return { project, clubs: tracked, pending: registrations.filter((r) => r.status === "pending").length, reported };
});

const lastTo = (t: Tracked) => t.reminders.filter((r) => !/advisor(-club)?:/.test(r.key) || /ask-advisor:/.test(r.key)).map((r) => r.on).sort().pop() ?? null;
export const dueFor = (t: Tracked, day: string) => !t.inBridge ? [] : due(t.state, day, new Set(t.reminders.map((r) => r.key)), lastTo(t));

/** Send one reminder and remember it. Remembered first, so two runs at once can't both send it. */
async function send(t: Tracked, r: Reminder, day: string) {
  const kind = PREFIX + r.key, to = r.to === "advisor" ? [t.state.advisorEmail!] : t.leaders.map((l) => l.email);
  if (!to.length) return false;
  const claimed = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reminder:${t.state.teamId}`}))`;
    if (await tx.clubEvent.findFirst({ where: { kind, teamId: t.state.teamId } })) return null;
    return tx.clubEvent.create({ data: { kind, actor: "system", teamId: t.state.teamId, ...(day === realToday() ? {} : { at: new Date(`${day}T21:00:00Z`) }) } });
  });
  if (!claimed) return false;
  const footer = r.to === "advisor" ? `You're receiving this email because ${t.state.name} listed you as its advisor. If this isn't correct, please reply and we'll remove you.` : `You're receiving this email because you lead ${t.state.name}. You can turn off reminders from your club's page.`;
  const results = await Promise.allSettled(to.map((email) => sendMail({ to: email, subject: r.subject, heading: r.heading, body: r.body, action: { label: r.label, url: BRIDGE_URL + r.path }, footer })));
  // Nobody got it, so try again tomorrow.
  if (results.every((x) => x.status === "rejected")) { console.error("[reminders]", r.key, results); await prisma.clubEvent.delete({ where: { id: claimed.id } }); return false; }
  return true;
}

/** Once a day. Safe to run twice. `dry` only lists what would go out. */
export async function runReminders({ day = realToday(), dry = false } = {}) {
  const s = await season(), events = await eventClubs(day, s?.project.id);
  const sent: { club: string; to: string; subject: string }[] = []; let failed = 0;
  // A club can be in the main project and in an event for another one. It still hears from us once a day, and the event is sooner.
  const wrote = new Set<string>();
  for (const t of [...events, ...(s?.clubs ?? [])]) {
    const dueNow = wrote.has(t.state.teamId) ? [] : dueFor(t, day);
    if (dueNow.length) wrote.add(t.state.teamId);
    for (const r of dueNow) if (dry || await send(t, r, day).catch((e) => { console.error("[reminders]", t.state.teamId, r.key, e); return false; })) sent.push({ club: t.state.name, to: r.to, subject: r.subject }); else failed++;
  }
  if (s && !dry) await digest(s, events.filter((t) => !s.clubs.some((c) => c.state.teamId === t.state.teamId)), day, sent.length);
  return { day, sent, failed };
}
/** Clubs in a shared event that's open or has just ended, whose project isn't the main one. Other clubs in those projects aren't emailed. */
async function eventClubs(day: string, mainProject = ""): Promise<Tracked[]> {
  const open = await prisma.sharedEvent.findMany({ where: { OR: [{ status: "open" }, { status: "ended", eventDate: { gte: addDays(day, -THANKS_FOR) } }] }, select: { id: true, projectIds: true } });
  const projects = [...new Set(open.flatMap((e) => e.projectIds))].filter((id) => id !== mainProject);
  return (await Promise.all(projects.map(seasonOf))).flatMap((s) => s?.clubs ?? []).filter((t) => t.state.fundraisers.some((f) => f.event && f.status !== "cancelled"));
}

/** One short email a day to staff, and only when something needs them. */
async function digest(s: Season, others: Tracked[], day: string, sentCount: number) {
  const kind = `${PREFIX}staff:${day}`;
  const at = [...s.clubs, ...others].map((t) => ({ t, p: position(t.state, day) })), review = at.filter((x) => x.p.stage === "with-us"), stuck = at.filter((x) => x.p.stage !== "with-us" && needsHelp(x.t, x.p, day));
  if (!review.length && !s.pending && !stuck.length) return;
  if (await prisma.clubEvent.findFirst({ where: { kind } })) return;
  await prisma.clubEvent.create({ data: { kind, actor: "system" } });
  const list = (xs: typeof at) => xs.slice(0, 8).map((x) => x.t.state.name).join(", ") + (xs.length > 8 ? `, and ${xs.length - 8} more` : ""), n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
  await tellStaff({
    subject: `Clubs today: ${n(s.pending + review.length, "thing")} to approve, ${stuck.length} stuck`, heading: "Your clubs today",
    body: [...(s.pending ? [`${n(s.pending, "new club")} awaiting approval.`] : []), ...(review.length ? [`${n(review.length, "fundraiser")} to review: ${list(review)}.`] : []), ...(stuck.length ? [`${n(stuck.length, "club")} stuck: ${list(stuck)}.`] : []), `${s.clubs.reduce((sum, t) => sum + t.commitment.count, 0)} of ${targetFor(s.project)} fundraisers are committed.`, `We sent ${n(sentCount, "reminder")} for you today.`],
    action: { label: "Open your clubs", url: `${BRIDGE_URL}/admin/clubs/track` },
  });
}

/** Staff or a leader asks for one more email to the advisor. Once a day at most. */
export async function nudgeAdvisor(t: { teamId: string; name: string; advisorEmail: string; fundraiserId?: string; title?: string }) {
  const kind = `${PREFIX}advisor:by-hand:${realToday()}`;
  if (await prisma.clubEvent.findFirst({ where: { kind, teamId: t.teamId } })) return false;
  await sendMail({
    to: t.advisorEmail, subject: `${t.name} is waiting for your approval`, heading: t.title ? `${t.title} needs your approval` : `${t.name} would like to fundraise online`,
    body: [`${t.name} can't publish its fundraiser without your approval. Students never handle funds, and you can withdraw your approval at any time.`, "It takes about a minute to respond. If your school requires a signed form, reply to this email and attach it."],
    action: { label: "Review and respond", url: `${BRIDGE_URL}/clubs/${t.teamId}${t.fundraiserId ? `/fundraisers/${t.fundraiserId}` : ""}` },
  });
  await prisma.clubEvent.create({ data: { kind, actor: "leader", teamId: t.teamId } });
  return true;
}

export const remindersOff = async (teamId: string) =>
  (await prisma.clubEvent.findFirst({ where: { teamId, kind: { in: ["reminders_off", "reminders_on"] } }, orderBy: { at: "desc" } }))?.kind === "reminders_off";
