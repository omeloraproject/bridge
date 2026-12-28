import type { Round } from "./commit.ts";
import { CLOSE_OUT_FROM } from "./close-out.ts";
import { longDate } from "./domain.ts";
import { addDays } from "./follow-up.ts";

/**
 * The plan for every open project, in order. Each stint is about a month of outreach and prep, then a month when clubs
 * hold their fundraisers. No database here, so tests can run it.
 */
export type PlanStep = { key: string; from: string; to: string; title: string; text: string; href: string; count: string; state: "done" | "now" | "next" | "late" };
type Stint = Round & { committed: number; finished: number };
type Wrap = { id: string; name: string; total: number; settled: number };

export function planSteps(stints: Stint[], wraps: Wrap[], day: string): PlanStep[] {
  const step = (s: Omit<PlanStep, "state">, done: boolean, must = true): PlanStep => ({ ...s, state: done ? "done" : day < s.from ? "next" : day <= s.to ? "now" : must ? "late" : "done" });
  const closeBy = addDays(CLOSE_OUT_FROM, 4), date = (d: string) => longDate(d).split(", ")[1];
  return [
    ...wraps.map((w) => step({ key: `close-${w.id}`, from: CLOSE_OUT_FROM, to: closeBy, title: `Close out ${w.name}`, text: "Message each club about its date, its result and its money.", href: `/admin/clubs/track?project=${w.id}`, count: `${w.settled} of ${w.total} ${w.total === 1 ? "club" : "clubs"} settled` }, w.total > 0 && w.settled === w.total)),
    ...stints.flatMap((r) => {
      const week = addDays(r.asking, 4), prep = addDays(r.asking, 7), eve = addDays(r.from, -1), committed = `${r.committed} of ${r.target} committed`, full = r.committed >= r.target;
      return [
        step({ key: `ask-${r.name}`, from: r.asking, to: week, title: `${r.name} stint: outreach`, text: `Send clubs and liaisons their links, and ask each one for a day in ${r.name}.`, href: "/admin/clubs/links", count: committed }, full, false),
        step({ key: `prep-${r.name}`, from: prep, to: eve, title: `${r.name} stint: get clubs ready`, text: `Calls, pages and school yeses. Every date in by ${date(r.by)}.`, href: "/admin/clubs/track", count: committed }, full, false),
        step({ key: `run-${r.name}`, from: r.from, to: r.closed, title: `${r.name} fundraisers`, text: `Clubs hold their fundraisers. Every page closed by ${date(r.closed)}.`, href: "/admin/clubs/track", count: `${r.finished} of ${r.target} finished` }, r.finished >= r.target),
      ];
    }),
  ].sort((a, b) => a.from.localeCompare(b.from));
}
/** What to do now, or what's coming first if nothing has started. */
export function upNext(steps: PlanStep[]) {
  const now = steps.filter((s) => s.state === "now" || s.state === "late"), next = steps.filter((s) => s.state === "next");
  return now.length ? now : next.filter((s) => s.from === next[0].from);
}
