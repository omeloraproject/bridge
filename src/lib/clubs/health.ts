import { GOAL_CENTS, type Round } from "./commit.ts";
import { dollars } from "./domain.ts";
import { daysBetween } from "./follow-up.ts";

/** Green, orange or red for a project, and why. No database here, so tests can run it. */
export type Light = "good" | "watch" | "behind" | "done" | "short" | "early" | "none" | "closing";
export const LIGHT_LABEL: Record<Light, string> = { good: "On track", watch: "Slipping", behind: "Behind", done: "Finished", short: "Ended under goal", early: "Just starting", none: "No target yet", closing: "Closing out" };
export type RoundHealth = { name: string; target: number; committed: number; finished: number; by: string; light: Light };
export type Health = { light: Light; reason: string };
type Measure = { now: number; plan: number; say: (n: number) => string };

/** How much of the way from one day to another we are, from 0 to 1. */
const through = (from: string, to: string, day: string) => Math.min(1, Math.max(0, daysBetween(from, day) / Math.max(1, daysBetween(from, to))));
/** At least 90% of the plan is on track. Under 60% is behind. */
const lightFor = (now: number, plan: number): Light => (now >= plan * 0.9 ? "good" : now >= plan * 0.6 ? "watch" : "behind");
const worst = (lights: Light[]) => (["behind", "watch", "good"] as const).find((l) => lights.includes(l)) ?? "early";

const planned = (r: Round, day: string) => ({ committed: Math.floor(r.target * through(r.asking, r.by, day)), finished: Math.floor(r.target * through(r.from, r.closed, day)) });
/** Too early to judge until the plan expects a few. */
const FEW = 3;
export function roundHealth(r: Round, n: { committed: number; finished: number }, day: string): RoundHealth {
  const plan = planned(r, day), lights = [...(plan.committed >= FEW ? [lightFor(n.committed, plan.committed)] : []), ...(plan.finished >= FEW ? [lightFor(n.finished, plan.finished)] : [])];
  return { name: r.name, target: r.target, ...n, by: r.by, light: worst(lights) };
}

export function healthOf(p: { status: string; start: string; end: string; goalCents: number; raisedCents: number; rounds: Round[]; committed: number; finished: number; /** Clubs in a project that's closing, and how many have settled or are late. */ clubs?: { total: number; settled: number; late: number } }, day: string): Health {
  if (p.status === "Completed") return p.goalCents && p.raisedCents && p.raisedCents < p.goalCents * 0.9 ? { light: "short", reason: `It ended with ${dollars(p.raisedCents)} of its ${dollars(p.goalCents)} goal.` } : { light: "done", reason: "This project is complete." };
  const over = p.end && p.end < day;
  // Nobody new is joining, so what matters is hearing back from every club and getting its money in.
  if (p.clubs?.total && !p.rounds.length) {
    const { total, settled, late } = p.clubs, left = total - settled;
    if (!left) return { light: "done", reason: "Every club has settled, so you can mark this project complete." };
    if (late) return { light: "behind", reason: `${late} ${late === 1 ? "club is" : "clubs are"} two weeks past ${late === 1 ? "its" : "their"} fundraiser and not settled.` };
    return { light: "closing", reason: `${settled} of ${total} clubs settled. Confirm the date, results and proceeds with ${settled ? `the other ${left}` : "each one"}.` };
  }
  if (!p.rounds.length || over) {
    if (!p.goalCents) return { light: "none", reason: "This project doesn't have a fundraising goal, so its progress can't be compared." };
    if (!over && !(p.start && p.end)) return { light: "none", reason: "This project doesn't have dates, so its progress can't be compared." };
    const plan = over ? p.goalCents : Math.round(p.goalCents * through(p.start, p.end, day));
    if (!plan) return { light: "early", reason: "This project hasn't started yet." };
    return { light: lightFor(p.raisedCents, plan), reason: over ? `It ended with ${dollars(p.raisedCents)} of its ${dollars(p.goalCents)} goal.` : `${dollars(p.raisedCents)} raised. The plan is ${dollars(plan)} by today.` };
  }
  const sum = (key: "committed" | "finished") => p.rounds.reduce((n, r) => n + planned(r, day)[key], 0), finished = sum("finished");
  const all: Measure[] = [
    { now: p.committed, plan: sum("committed"), say: (n: number) => `${n} committed` },
    ...(finished >= FEW ? [{ now: p.finished, plan: finished, say: (n: number) => `${n} finished` }, { now: p.raisedCents, plan: finished * GOAL_CENTS, say: (n: number) => `${dollars(n)} raised` }] : []),
  ].filter((m) => m.plan >= FEW);
  if (!all.length) return { light: "early", reason: p.committed ? `${p.committed} committed already. It's too early to compare with the plan.` : "It's too early to compare with the plan." };
  const low = all.sort((a, b) => a.now / a.plan - b.now / b.plan)[0];
  return { light: lightFor(low.now, low.plan), reason: `${low.say(low.now)}. The plan is ${low.say(low.plan).replace(/ (committed|finished|raised)$/, "")} by today.` };
}

export type MoneyDay = { date: string; cents: number; total: number };
/** Payments added up by day, with a running total. */
export function moneyByDay(entries: { date: string; cents: number }[]): MoneyDay[] {
  const days = new Map<string, number>();
  for (const e of entries) if (e.cents) days.set(e.date, (days.get(e.date) ?? 0) + e.cents);
  let total = 0;
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, cents]) => ({ date, cents, total: (total += cents) }));
}
