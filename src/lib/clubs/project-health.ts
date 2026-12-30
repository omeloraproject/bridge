import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { memberships } from "./access";
import { byUrgency, closing, type Closing } from "./close-out";
import { inDays, roundsFor } from "./commit";
import { costsOf, longDate, moneyFor } from "./domain";
import { counts, COUNTS_AT, position, STAGE_LABEL } from "./follow-up";
import { healthOf, moneyByDay, roundHealth, type Health, type MoneyDay, type RoundHealth } from "./health";
import { planSteps } from "./plan";
import { allProjects, links, num, read, str, teamRows, today, type Project } from "./records";
import { dayOf, lastContact, season } from "./reminders";

/** One club on a project's card. */
export type CardClub = { teamId: string; name: string; line: string; cents: number; done: boolean; late: boolean };
export type ProjectCard = Health & {
  project: Project; raisedCents: number; netCents: number; /** What clubs say they raised that hasn't reached us. */ reportedCents: number; money: MoneyDay[];
  finished: number; inProgress: number; committed: number; target: number; /** Closed, but too few people paid to count. */ small: number; /** Signed up on the older site, with no result. */ quiet: number; rounds: RoundHealth[]; day: string;
  clubs: CardClub[]; /** Everything about each club, when the project is closing and not taking sign-ups. */ closing: Closing[];
};
/** Taking sign-ups, or still waiting on clubs. */
export const isActive = (p: Project) => p.status !== "Completed";

/** Every project, the latest one first. The counts are numbers only. Club names are for directors. */
export const projectCards = cache(async (day = today()): Promise<ProjectCard[]> => {
  const [projects, history, pages, donations, all, s, people, events] = await Promise.all([
    allProjects(), read("Teams History"), read("Team Fundraisers"), read("Donations"),
    prisma.clubFundraiser.findMany({ select: { teamId: true, projectId: true, participationId: true, airtableId: true, status: true, eventDate: true, orderDeadline: true, endedAt: true, payments: { include: { lines: true } }, costs: true, unitCostCents: true } }), season(), memberships(),
    prisma.clubEvent.findMany({ where: { kind: { in: ["contacted", "contact_undone", "money_arrived", "money_undone"] } }, orderBy: { at: "asc" } }),
  ]);
  const holding = new Set(projects.filter((p) => isActive(p) && !p.open).map((p) => p.id)), rows = history.filter((h) => !str(h.fields.Cancelled));
  const teams = new Map((await teamRows(rows.filter((h) => holding.has(links(h.fields.Project)[0])).flatMap((h) => links(h.fields.Team)))).map((t) => [t.id, t.fields]));
  const ours = new Set(all.map((f) => f.airtableId).filter(Boolean)), older = new Map(pages.filter((p) => !ours.has(p.id)).map((p) => [p.id, p]));
  // Pages made here are paid through Bridge, so their donations are already in `payments`.
  const verified = donations.filter((d) => str(d.fields.Status) === "Verified" && !str(d.fields["Refunded At"]) && !links(d.fields["Linked Team Project"]).some((id) => ours.has(id)));
  return projects.map((project): ProjectCard => {
    const own = all.filter((f) => f.projectId === project.id), payments = own.flatMap((f) => f.payments), bridge = moneyFor(payments, own.flatMap(costsOf));
    const pageOf = (d: (typeof verified)[number]) => links(d.fields["Linked Team Project"]).map((id) => older.get(id)).find(Boolean);
    const gifts = verified.filter((d) => links(d.fields["Linked Project"]).includes(project.id) || links(pageOf(d)?.fields["Linked Project"]).includes(project.id)).map((d) => ({ date: dayOf(new Date(str(d.fields["Donation Date"]) || d.createdTime))!, cents: Math.round(num(d.fields.Value) * 100), row: links(pageOf(d)?.fields["Teams History"])[0] }));

    // Clubs from the older site, which have no fundraiser here.
    const past = rows.filter((h) => links(h.fields.Project).includes(project.id) && !own.some((f) => f.participationId === h.id)).map((h) => {
      const teamId = links(h.fields.Team)[0] ?? "", said = num(h.fields["Reported Cents"]), got = gifts.filter((g) => g.row === h.id).reduce((n, g) => n + g.cents, 0);
      const arrived = events.filter((e) => e.teamId === teamId && e.projectId === project.id && e.kind.startsWith("money_")).pop();
      return { h, teamId, said, got, arrivedOn: arrived?.kind === "money_arrived" ? dayOf(arrived.at)! : "" };
    });
    // Money staff saw arrive that no donation is matched to. It counts once.
    const seen = past.filter((p) => p.arrivedOn && p.said > p.got).map((p) => ({ date: p.arrivedOn, cents: p.said - p.got }));
    const given = [...gifts, ...seen].reduce((n, g) => n + g.cents, 0), raisedCents = bridge.collected + given;
    const ended = own.map((f) => ({ ...f, day: f.eventDate ?? f.orderDeadline ?? dayOf(f.endedAt), done: counts({ status: f.status, payments: f.payments.filter((p) => p.refundedCents < p.grossCents).length }) })).filter((f) => f.status === "ended");
    const done = ended.filter((f) => f.done), finished = done.length + past.filter((p) => p.said || p.got).length;

    const closingClubs = !holding.has(project.id) ? [] : past.flatMap(({ h, teamId, said, got, arrivedOn }) => {
      const t = teams.get(teamId); if (!t) return [];
      const lead = people.find((m) => m.teamId === teamId && m.as === "leader")?.name ?? "";
      return [closing({
        teamId, participationId: h.id, name: str(t["Team Name"]) || "Club", first: lead.includes("@") ? "" : lead.split(" ")[0], idea: str(h.fields["Fundraiser Idea"]), date: str(h.fields["Event Date"]), reportedCents: said, gotCents: got,
        sent: !!str(h.fields["Funds Submitted"]), arrived: !!arrivedOn, contactedOn: lastContact(events.filter((e) => e.teamId === teamId)), note: { text: str(t["Next Action"]), on: str(t["Next Action Date"]) },
      }, day)];
    }).sort(byUrgency);
    const mine = s?.project.id === project.id ? s.clubs : [];
    const clubs: CardClub[] = closingClubs.length ? closingClubs.map((c) => ({ teamId: c.teamId, name: c.name, line: c.line, cents: Math.max(c.reportedCents, c.gotCents), done: c.settled, late: c.late }))
      : mine.map((t) => { const p = position(t.state, day), over = p.stage === "finished", counted = !own.some((f) => f.teamId === t.state.teamId && f.status === "ended") || done.some((f) => f.teamId === t.state.teamId); return { teamId: t.state.teamId, name: t.state.name, line: !over && t.commitment.count ? `Committed for ${longDate(t.commitment.date!)}` : over && !counted ? `Closed with fewer than ${COUNTS_AT} people paying` : STAGE_LABEL[p.stage], cents: t.collectedCents, done: over && counted, late: false }; }).sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));

    const rounds = project.open ? roundsFor(project) : [], dates = mine.flatMap((t) => t.commitment.dates);
    const goalCents = project.goal * 100, target = rounds.reduce((n, r) => n + r.target, 0) || project.clubTarget;
    return {
      project, raisedCents, netCents: bridge.net + given, reportedCents: past.reduce((n, p) => n + (p.arrivedOn ? 0 : Math.max(0, p.said - p.got)), 0), day,
      money: moneyByDay([...payments.map((p) => ({ date: dayOf(p.paidAt)!, cents: p.grossCents - p.refundedCents })), ...gifts, ...seen]),
      finished, small: ended.length - done.length, inProgress: own.filter((f) => !["ended", "cancelled"].includes(f.status)).length + closingClubs.filter((c) => !c.settled && !c.reportedCents).length, quiet: project.open || closingClubs.length ? 0 : past.filter((p) => !p.said && !p.got).length,
      committed: dates.length, target, clubs, closing: closingClubs, rounds: rounds.map((r) => roundHealth(r, { committed: dates.filter((d) => inDays(d, [r])).length, finished: done.filter((f) => inDays(f.day, [r])).length }, day)),
      ...healthOf({ status: project.status, start: project.start, end: project.end, goalCents, raisedCents, rounds, committed: dates.length, finished, clubs: { total: closingClubs.length, settled: closingClubs.filter((c) => c.settled).length, late: closingClubs.filter((c) => c.late).length } }, day),
    };
  }).sort((a, b) => Number(b.project.open) - Number(a.project.open) || Number(!isActive(a.project)) - Number(!isActive(b.project)) || b.project.start.localeCompare(a.project.start) || a.project.name.localeCompare(b.project.name));
});

/** The plan for every project that isn't complete, with today's numbers. */
export function planFor(cards: ProjectCard[], day: string) {
  const open = cards.find((c) => c.project.open);
  return planSteps(open ? roundsFor(open.project).map((r) => { const h = open.rounds.find((x) => x.name === r.name)!; return { ...r, committed: h.committed, finished: h.finished }; }) : [],
    cards.filter((c) => c.closing.length).map((c) => ({ id: c.project.id, name: c.project.name, total: c.closing.length, settled: c.closing.filter((x) => x.settled).length })), day);
}
