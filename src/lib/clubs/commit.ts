import { isDate, longDate, type Kind } from "./domain.ts";
import { addDays, daysBetween, needsAdvisor, type ClubState, type FundraiserState } from "./follow-up.ts";

/**
 * What counts as committed: a named leader, an idea, a date in a round, a page sent for review, and, at high schools,
 * the advisor's yes. Being interested doesn't count. Sign-up, the club's page, reminders, Track clubs and the project
 * cards all use this one rule. No database here, so tests can run it.
 */
export type Round = {
  name: string; /** The days a fundraiser can be on. */ from: string; to: string;
  /** When we start asking clubs, when we want every date by, and when every page should be closed. */ asking: string; by: string; closed: string;
  target: number;
};
/** Two stints of 50. We ask in the first week of the month before, so clubs get about a month to prepare. A club can pick either one. */
export const ROUNDS: Round[] = [
  { name: "February", from: "2027-02-01", to: "2027-02-26", asking: "2027-01-04", by: "2027-02-05", closed: "2027-02-28", target: 50 },
  { name: "March", from: "2027-03-01", to: "2027-03-26", asking: "2027-02-01", by: "2027-02-26", closed: "2027-03-31", target: 50 },
];
/** What we ask each club to aim for. A place to start, not something they have to reach. */
export const GOAL_CENTS = 25_000;
export type Days = Pick<Round, "name" | "from" | "to">;

/** The rounds a project is open for. One with its own dates has none, and uses those dates instead. */
export const roundsFor = (project: { start?: string; end?: string }): Round[] => ROUNDS.flatMap((r) => {
  const from = project.start && project.start > r.from ? project.start : r.from, to = project.end && project.end < r.to ? project.end : r.to;
  return from <= to ? [{ ...r, from, to }] : [];
});
/** The stint we're asking clubs for now: February's until the end of January, then March's. */
export const askingRound = (rounds: Round[], today: string): Round | undefined => rounds.filter((r) => r.asking <= today).pop() ?? rounds[0];
/** Every stretch of days a fundraiser can be on. Empty when a project has no dates at all. */
export const daysFor = (project: { start?: string; end?: string }): Days[] => {
  const rounds = roundsFor(project);
  return rounds.length ? rounds : project.start && project.end ? [{ name: "", from: project.start, to: project.end }] : [];
};
/** The days someone can still pick today. */
export const openDays = (project: { start?: string; end?: string }, today: string): Days[] => daysFor(project).filter((d) => d.to >= today).map(({ name, from, to }) => ({ name, from: from > today ? from : today, to }));
export const inDays = (date: string | null | undefined, days: Days[]) => !!date && isDate(date) && days.some((d) => date >= d.from && date <= d.to);
/** "February 1 to 26", or "February 1 to 26 or March 1 to 26". */
export function daysText(days: Days[]) {
  const day = (d: string) => longDate(d).split(", ")[1];
  return new Intl.ListFormat("en-US", { type: "disjunction" }).format(days.map(({ from, to }) => { const [a, b] = [day(from), day(to)]; return a === b ? a : a.split(" ")[0] === b.split(" ")[0] ? `${a} to ${b.split(" ")[1]}` : `${a} to ${b}`; }));
}

/** What the one date means for each kind of fundraiser. */
export const DATE_LABEL: Record<Kind, string> = { ticketed: "What is the date of your event?", product: "When will you distribute orders?", donation: "When should your campaign end?" };
/** "on Friday, February 12", or "until Friday, February 12" for a page people give to. */
export const whenText = (kind: string, date: string) => `${kind === "donation" ? "until" : "on"} ${longDate(date)}`;
/** Orders close three days before pickup, so there's time to buy. Empty when that day has passed. */
export const ordersClose = (pickup: string, today: string) => { const day = addDays(pickup, -3); return day >= today ? day : ""; };
/** December's fundraisers ran out of time, so say it early. Null when there's enough. */
export function tightTiming(idea: { name: string; weeks: number }, date: string, today: string) {
  if (!isDate(date) || date < today) return null;
  const days = daysBetween(today, date);
  return days >= idea.weeks * 7 ? null : `${idea.name} usually takes about ${idea.weeks} ${idea.weeks === 1 ? "week" : "weeks"} to plan, and your date is ${days === 0 ? "today" : days === 1 ? "tomorrow" : `${days} days away`}. We recommend choosing a later date if possible.`;
}

export type Step = { key: "leader" | "idea" | "date" | "page" | "advisor"; label: string; done: boolean };
export type Plan = { idea: string | null; date: string | null };
const SENT = ["in_review", "approved", "published", "ended"];

function stepsFor(c: ClubState, leaders: number, days: Days[], f: FundraiserState | null, plan: Plan | null): Step[] {
  const date = f ? f.eventDate ?? f.orderDeadline : plan?.date;
  return [
    { key: "leader", label: "A leader", done: leaders > 0 },
    { key: "idea", label: "An idea", done: !!f || !!plan?.idea },
    { key: "date", label: days.length && !f?.event ? `A date from ${daysText(days)}` : "A date", done: days.length && !f?.event ? inDays(date, days) : !!date },
    { key: "page", label: "Your page submitted for review", done: !!f && SENT.includes(f.status) },
    ...(c.highSchool ? [{ key: "advisor" as const, label: "Advisor approval", done: f ? !needsAdvisor(c, f) : c.advisorDecision === "yes" && !c.advisorChecks }] : []),
  ];
}
export type Commitment = { /** How many of its fundraisers count. */ count: number; /** The day of each one that counts. */ dates: string[]; steps: Step[]; date: string | null; fundraiser: FundraiserState | null };
/** How many of a club's fundraisers are committed, and what the closest one still needs. */
export function commitment(c: ClubState, leaders: number, days: Days[], plan: Plan | null = null): Commitment {
  const left = (steps: Step[]) => steps.filter((s) => !s.done).length;
  const all = c.fundraisers.filter((f) => f.status !== "cancelled").map((f) => ({ f, steps: stepsFor(c, leaders, days, f, null) }));
  // A no from the advisor stops the whole club, whatever kind of school it is.
  const dates = c.advisorDecision === "no" ? [] : all.filter((x) => !left(x.steps)).map((x) => (x.f.eventDate ?? x.f.orderDeadline)!);
  const best = all.sort((a, b) => left(a.steps) - left(b.steps))[0];
  return { count: dates.length, dates, steps: best?.steps ?? stepsFor(c, leaders, days, null, plan), date: (best ? best.f.eventDate ?? best.f.orderDeadline : plan?.date) || null, fundraiser: best?.f ?? null };
}
const NEEDS: Record<Step["key"], string> = { leader: "a leader", idea: "an idea", date: "a date", page: "a submitted page", advisor: "advisor approval" };
export const stillNeeds = (steps: Step[]) => new Intl.ListFormat("en-US").format(steps.filter((s) => !s.done).map((s) => NEEDS[s.key]));
