import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { contactLine, contactsByClub, memberships } from "./access";
import { byUrgency, closing, type Closing } from "./close-out";
import { inDays, roundsFor } from "./commit";
import { longDate, moneyFor, ticketsSold } from "./domain";
import { counts, position, reached, shortBy, STAGE_LABEL } from "./follow-up";
import { isVerified, otherMoney } from "./other-money";
import { addUp, giftProject, keptById } from "./project-money";
import { healthOf, moneyByDay, roundHealth, type Health, type MoneyDay, type RoundHealth } from "./health";
import { planSteps, type Shared } from "./plan";
import { isIn } from "./event-rules";
import { allProjects, links, num, read, str, teamRows, today, type Project } from "./records";
import { dayOf, lastContact, season } from "./reminders";

/** One club on a project's card. */
export type CardClub = { teamId: string; name: string; line: string; cents: number; done: boolean; late: boolean };
export type ProjectCard = Health & {
  project: Project; raisedCents: number; netCents: number; /** What clubs say they raised, or someone entered in Airtable, that we haven't confirmed. */ reportedCents: number; /** Received, but with no costs in Airtable yet, so it isn't in `netCents`. */ uncosted: { count: number; cents: number }; /** Part of `reportedCents` with no costs in Airtable yet. */ reportedUncostedCents: number; money: MoneyDay[];
  finished: number; inProgress: number; committed: number; target: number; /** Closed, but too few people paid to count. */ small: number; /** Signed up on the older site, with no result. */ quiet: number; rounds: RoundHealth[]; day: string;
  clubs: CardClub[]; /** Everything about each club, when the project is closing and not taking sign-ups. */ closing: Closing[]; /** Clubs in a completed project that reported money we haven't matched. */ owing: Closing[];
};
type Paid = { status: string; sharedEvent: { ticketGoal: number } | null; payments: (Parameters<typeof ticketsSold>[0][number] & { refundedCents: number; grossCents: number })[] };
/** What decides whether a saved fundraiser counts: tickets for a club's part of a shared one, and people paying for its own. */
const tally = (f: Paid) => ({ status: f.status, payments: f.payments.filter((p) => p.refundedCents < p.grossCents).length, ...(f.sharedEvent ? { event: { sold: ticketsSold(f.payments), goal: f.sharedEvent.ticketGoal } } : {}) });

/** The Fundraisers we run that haven't happened yet, soonest first. */
export const sharedFundraisers = cache(async (): Promise<(Shared & { goal: number; target: number | null; minTickets: number | null; live: number })[]> => {
  const all = await prisma.sharedEvent.findMany({ where: { status: { in: ["draft", "open"] } }, orderBy: { eventDate: "asc" }, include: { fundraisers: { select: { teamId: true, status: true, sharedEvent: { select: { ticketGoal: true } }, chaperonePhone: true, payments: { include: { lines: true } } } } } });
  return all.map((e) => { const inIt = e.fundraisers.filter(isIn), done = inIt.map(tally); return {
    slug: e.slug, title: e.title, status: e.status, createdOn: dayOf(e.createdAt)!, eventDate: e.eventDate, joinBy: e.joinBy, advisorBy: e.advisorBy, depositDue: e.depositDue, minTickets: e.minTickets, goal: e.ticketGoal, target: e.ticketTarget,
    clubs: inIt.length, live: inIt.filter((f) => f.status === "published").length, named: inIt.filter((f) => f.chaperonePhone).length, sold: done.reduce((n, d) => n + (d.event?.sold ?? 0), 0), reached: done.filter(reached).length,
  }; });
});

/** Taking sign-ups, or still waiting on clubs. */
export const isActive = (p: Project) => p.status !== "Completed";

/** Every project, the latest one first. The counts are numbers only. Club names are for directors. */
export const projectCards = cache(async (day = today()): Promise<ProjectCard[]> => {
  const [contacts, projects, history, pages, donations, all, s, people, events, lines] = await Promise.all([
    contactsByClub(),
    allProjects(), read("Teams History"), read("Team Fundraisers"), read("Donations"),
    prisma.clubFundraiser.findMany({ select: { id: true, sharedEventId: true, teamId: true, teamName: true, title: true, projectId: true, participationId: true, airtableId: true, status: true, sharedEvent: { select: { ticketGoal: true } }, eventDate: true, orderDeadline: true, endedAt: true, payments: { include: { lines: true } }, costs: true, unitCostCents: true } }), season(), memberships(),
    prisma.clubEvent.findMany({ where: { kind: { in: ["contacted", "contact_undone", "money_arrived", "money_undone"] } }, orderBy: { at: "asc" } }), otherMoney(),
  ]), kept = keptById(all);
  // A project can take new clubs and still have some from the older site to settle with, such as the holiday projects.
  const fromBefore = (h: (typeof history)[number]) => str(h.fields.Key).startsWith("phase1:"), settling = (h: (typeof history)[number], p: Project) => isActive(p) && (!p.open || fromBefore(h));
  /** A completed project only has clubs that reported money, in case some of it never reached us. */
  const owes = (h: (typeof history)[number], p: Project) => p.status === "Completed" && num(h.fields["Reported Cents"]) > 0;
  const byId = new Map(projects.map((p) => [p.id, p])), rows = history.filter((h) => !str(h.fields.Cancelled));
  const teams = new Map((await teamRows(rows.filter((h) => { const p = byId.get(links(h.fields.Project)[0]); return !!p && (settling(h, p) || owes(h, p)); }).flatMap((h) => links(h.fields.Team)))).map((t) => [t.id, t.fields]));
  const pagesHere = new Set(all.map((f) => f.airtableId).filter(Boolean)), older = new Map(pages.filter((p) => !pagesHere.has(p.id)).map((p) => [p.id, p]));
  // Pages made here are paid through Bridge, so their donations are already in `payments`.
  const verified = donations.filter((d) => isVerified(d.fields) && !links(d.fields["Linked Team Project"]).some((id) => pagesHere.has(id))), known = new Set(byId.keys());
  return projects.map((project): ProjectCard => {
    // A cancelled page's money goes back to its buyers, so it was never raised.
    const own = all.filter((f) => f.projectId === project.id), counted = own.filter(isIn), payments = counted.flatMap((f) => f.payments), collected = moneyFor(payments).collected, net = counted.reduce((n, f) => n + (kept.get(f.id) ?? 0), 0);
    // Fundraisers entered by hand, and cash added to ours. Only Airtable has these.
    const typed = lines.filter((l) => l.projectId === project.id), extra = addUp(typed);
    const pageOf = (d: (typeof verified)[number]) => links(d.fields["Linked Team Project"]).map((id) => older.get(id)).find(Boolean);
    const gifts = verified.filter((d) => giftProject(d, older, known) === project.id).map((d) => ({ date: dayOf(new Date(str(d.fields["Donation Date"]) || d.createdTime))!, cents: Math.round(num(d.fields.Value) * 100), row: links(pageOf(d)?.fields["Teams History"])[0] }));

    // Clubs from the older site. One that has joined a new fundraiser since still has to settle its last one.
    const past = rows.filter((h) => links(h.fields.Project).includes(project.id) && (fromBefore(h) || !own.some((f) => f.participationId === h.id))).map((h) => {
      const teamId = links(h.fields.Team)[0] ?? "", said = num(h.fields["Reported Cents"]), got = gifts.filter((g) => g.row === h.id).reduce((n, g) => n + g.cents, 0);
      const arrived = events.filter((e) => e.teamId === teamId && e.projectId === project.id && e.kind.startsWith("money_")).pop();
      return { h, teamId, said, got, arrivedOn: arrived?.kind === "money_arrived" ? dayOf(arrived.at)! : "" };
    });
    // Money staff saw arrive that no donation is matched to. It counts once.
    const seen = past.filter((p) => p.arrivedOn && p.said > p.got).map((p) => ({ date: p.arrivedOn, cents: p.said - p.got }));
    const given = [...gifts, ...seen].reduce((n, g) => n + g.cents, 0), raisedCents = collected + given + extra.raised;
    const ended = own.map((f) => ({ ...f, day: f.eventDate ?? f.orderDeadline ?? dayOf(f.endedAt), done: counts(tally(f)) })).filter((f) => f.status === "ended");
    const done = ended.filter((f) => f.done), finished = done.length + past.filter((p) => p.said || p.got).length;

    const toClosing = (list: typeof past) => list.flatMap(({ h, teamId, said, got, arrivedOn }) => {
      const t = teams.get(teamId); if (!t) return [];
      const on = contacts.get(teamId) ?? [], lead = people.find((m) => m.teamId === teamId && m.as === "leader")?.name ?? on[0]?.name ?? "";
      return [closing({
        teamId, participationId: h.id, name: str(t["Team Name"]) || "Club", first: lead.includes("@") ? "" : lead.split(" ")[0], contact: contactLine(on) || (str(t["Club Instagram"]) && `${str(t["Club Instagram"])} on Instagram`), idea: str(h.fields["Fundraiser Idea"]), date: str(h.fields["Event Date"]), reportedCents: said, gotCents: got,
        sent: !!str(h.fields["Funds Submitted"]), arrived: !!arrivedOn, contactedOn: lastContact(events.filter((e) => e.teamId === teamId)), note: { text: str(t["Next Action"]), on: str(t["Next Action Date"]) },
      }, day)];
    }).sort(byUrgency), closingClubs = toClosing(past.filter((p) => settling(p.h, project))), owing = toClosing(past.filter((p) => owes(p.h, project) && p.said > p.got));
    const mine = s?.project.id === project.id ? s.clubs : [];
    const settlingUp: CardClub[] = closingClubs.map((c) => ({ teamId: c.teamId, name: c.name, line: c.line, cents: Math.max(c.reportedCents, c.gotCents), done: c.settled, late: c.late }));
    const now: CardClub[] = !mine.length ? own.filter(isIn).map((f) => ({ teamId: f.teamId, name: f.teamName, line: f.sharedEvent ? `${f.title}, ${ticketsSold(f.payments)} tickets sold` : f.title, cents: moneyFor(f.payments).collected, done: f.status === "ended" && counts(tally(f)), late: false }))
      : mine.map((t) => { const p = position(t.state, day), over = p.stage === "finished", counted = !own.some((f) => f.teamId === t.state.teamId && f.status === "ended") || done.some((f) => f.teamId === t.state.teamId); return { teamId: t.state.teamId, name: t.state.name, line: !over && t.commitment.count ? `Committed for ${longDate(t.commitment.date!)}` : over && !counted ? (p.fundraiser ? shortBy(p.fundraiser) : STAGE_LABEL[p.stage]) : STAGE_LABEL[p.stage], cents: t.collectedCents, done: over && counted, late: false }; }).sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
    const clubs = [...settlingUp.filter((c) => !c.done), ...now, ...settlingUp.filter((c) => c.done)];

    // Only the project with a club target is part of the February and March plan.
    const rounds = project.open && project.clubTarget ? roundsFor(project) : [], dates = mine.flatMap((t) => t.commitment.dates);
    const goalCents = project.goal * 100, target = rounds.reduce((n, r) => n + r.target, 0) || project.clubTarget;
    return {
      project, raisedCents, netCents: net + given + extra.kept, reportedCents: extra.reported + past.reduce((n, p) => n + (p.arrivedOn ? 0 : Math.max(0, p.said - p.got)), 0), uncosted: { count: extra.uncosted.length, cents: extra.uncosted.reduce((n, l) => n + l.cents, 0) }, reportedUncostedCents: extra.reportedUncosted.reduce((n, l) => n + l.cents, 0), day,
      money: moneyByDay([...payments.map((p) => ({ date: dayOf(p.paidAt)!, cents: p.grossCents - p.refundedCents })), ...gifts, ...seen, ...typed.filter((l) => l.received && l.cents && l.date).map((l) => ({ date: l.date, cents: l.cents }))]),
      // The club target is about clubs, so a project with one doesn't count ours.
      finished: finished + (rounds.length ? 0 : typed.filter((l) => l.finished && !l.bridge).length), small: ended.length - done.length, inProgress: own.filter((f) => !["ended", "cancelled"].includes(f.status)).length + closingClubs.filter((c) => !c.settled && !c.reportedCents).length, quiet: project.open || closingClubs.length ? 0 : past.filter((p) => !p.said && !p.got).length,
      committed: dates.length, target, clubs, closing: closingClubs, owing, rounds: rounds.map((r) => roundHealth(r, { committed: dates.filter((d) => inDays(d, [r])).length, finished: done.filter((f) => inDays(f.day, [r])).length }, day)),
      ...healthOf({ status: project.status, start: project.start, end: project.end, goalCents, raisedCents, rounds, committed: dates.length, finished, clubs: { total: closingClubs.length, settled: closingClubs.filter((c) => c.settled).length, late: closingClubs.filter((c) => c.late).length } }, day),
    };
  }).sort((a, b) => Number(b.project.open) - Number(a.project.open) || Number(!isActive(a.project)) - Number(!isActive(b.project)) || b.project.start.localeCompare(a.project.start) || a.project.name.localeCompare(b.project.name));
});

/** The plan for every Fundraiser and every project that isn't complete, with today's numbers. */
export function planFor(cards: ProjectCard[], day: string, shared: Shared[]) {
  const open = cards.find((c) => c.rounds.length);
  return planSteps(open ? roundsFor(open.project).map((r) => { const h = open.rounds.find((x) => x.name === r.name)!; return { ...r, committed: h.committed, finished: h.finished }; }) : [],
    cards.filter((c) => c.closing.length).map((c) => ({ id: c.project.id, name: c.project.name, total: c.closing.length, settled: c.closing.filter((x) => x.settled).length })), day, shared);
}
