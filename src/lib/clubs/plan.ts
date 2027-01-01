import type { Round } from "./commit.ts";
import { CLOSE_OUT_FROM } from "./close-out.ts";
import { longDate, shortDate } from "./domain.ts";
import { addDays } from "./follow-up.ts";

/**
 * The plan, in order: each Fundraiser we run and the days it depends on, each month's goal for Team Fundraisers, and the
 * projects still closing. No database here, so tests can run it.
 */
export type PlanStep = { key: string; from: string; to: string; title: string; text: string; href: string; count: string; state: "done" | "now" | "next" | "late" };
type Stint = Round & { committed: number; finished: number };
type Wrap = { id: string; name: string; total: number; settled: number };
/** One Fundraiser we run, and how its clubs are doing. */
export type Shared = { slug: string; title: string; status: string; createdOn: string; eventDate: string; joinBy: string; advisorBy: string; depositDue: string | null; clubs: number; /** Clubs that told us who's coming with them. */ named: number; sold: number; /** Team Fundraisers that have sold enough to count. */ reached: number };

/** What each Fundraiser needs from us, by its own dates. */
export function sharedSteps(all: Shared[], day: string): PlanStep[] {
  return all.filter((e) => e.status === "draft" || e.status === "open").flatMap((e) => {
    const href = `/admin/clubs/events/${e.slug}`, clubs = `${e.clubs} ${e.clubs === 1 ? "club" : "clubs"}`, before = (d: string, n: number) => [addDays(d, -n), e.createdOn].sort().pop()!;
    const step = (key: string, from: string, to: string, title: string, text: string, count: string, done: boolean, must = true): PlanStep => ({ key: `${key}-${e.slug}`, from: from > to ? to : from, to, title, text, href, count, state: done ? "done" : day < from ? "next" : day <= to ? "now" : must ? "late" : "done" });
    if (e.status === "draft") return [step("open", e.createdOn, e.joinBy, `Open registration for ${e.title}`, "Complete its details so that clubs can join.", "Not open yet", false)];
    // Once the day has passed, all that's left is to finish it.
    if (day > e.eventDate) return [step("hold", e.eventDate, e.eventDate, `Finish ${e.title}`, "Check that clubs have sent their photos, then finish the event to close every club's page.", `${e.reached} of ${clubs} reached the ticket goal`, false)];
    return [
      step("invite", e.createdOn, e.joinBy, `Invite clubs to ${e.title}`, "Send clubs the registration link. Each one that joins gets its own Team Fundraiser.", `${clubs} joined`, false, false),
      step("people", before(e.advisorBy, 7), e.advisorBy, `Confirm who's attending ${e.title}`, "Each club needs an advisor or group lead.", `${e.named} of ${clubs} confirmed`, e.clubs > 0 && e.named === e.clubs, e.clubs > 0),
      ...(e.depositDue ? [step("deposit", before(e.depositDue, 4), e.depositDue, `Pay the deposit for ${e.title}`, "Check ticket sales first, then decide whether to go ahead.", `${e.sold} ${e.sold === 1 ? "ticket" : "tickets"} sold`, false, false)] : []),
      step("hold", e.eventDate, e.eventDate, `Hold ${e.title}`, "Check guests in, then finish the event to close every club's page.", `${e.reached} of ${clubs} reached the ticket goal`, false),
    ];
  });
}

export function planSteps(stints: Stint[], wraps: Wrap[], day: string, shared: Shared[] = []): PlanStep[] {
  const step = (s: Omit<PlanStep, "state">, done: boolean, must = true): PlanStep => ({ ...s, state: done ? "done" : day < s.from ? "next" : day <= s.to ? "now" : must ? "late" : "done" });
  const closeBy = addDays(CLOSE_OUT_FROM, 4), date = (d: string) => longDate(d).split(", ")[1];
  return [
    ...sharedSteps(shared, day),
    ...wraps.map((w) => step({ key: `close-${w.id}`, from: CLOSE_OUT_FROM, to: closeBy, title: `Close out ${w.name}`, text: "Contact each club about its date, results and proceeds.", href: `/admin/clubs/track?project=${w.id}`, count: `${w.settled} of ${w.total} ${w.total === 1 ? "club" : "clubs"} settled` }, w.total > 0 && w.settled === w.total)),
    ...stints.flatMap((r) => {
      // Once a Fundraiser has a date in this month, its own steps say what's left.
      const set = shared.find((e) => e.eventDate >= r.from && e.eventDate <= r.closed);
      const week = addDays(r.asking, 4), prep = addDays(r.asking, 7), eve = addDays(r.from, -1), committed = `${r.committed} of ${r.target} committed`, full = r.committed >= r.target;
      return [
        step({ key: `ask-${r.name}`, from: r.asking, to: week, title: `Plan ${r.name}'s fundraiser`, text: set ? `${set.title} is set for ${longDate(set.eventDate)}.` : "Set its date and venue, then invite clubs to run a Team Fundraiser in it.", href: set ? `/admin/clubs/events/${set.slug}` : "/admin/clubs/events/new", count: set ? shortDate(set.eventDate) : committed }, !!set || full, false),
        step({ key: `prep-${r.name}`, from: prep, to: eve, title: `Get clubs ready for ${r.name}`, text: `Complete calls and school approvals, with every club confirmed by ${date(r.by)}.`, href: "/admin/clubs/track", count: committed }, full, false),
        step({ key: `run-${r.name}`, from: r.from, to: r.closed, title: `Run ${r.name}'s Team Fundraisers`, text: `Clubs hold their fundraisers, with every page closed by ${date(r.closed)}.`, href: "/admin/clubs/track", count: `${r.finished} of ${r.target} finished` }, r.finished >= r.target),
      ];
    }),
  ].sort((a, b) => a.from.localeCompare(b.from));
}
/** What to do now and in the next week. When there's nothing that soon, whatever comes first. */
export function upNext(steps: PlanStep[], day: string) {
  const soon = steps.filter((s) => s.state === "now" || s.state === "late" || (s.state === "next" && s.from < addDays(day, 7))), next = steps.filter((s) => s.state === "next");
  return soon.length ? soon : next.filter((s) => s.from === next[0].from);
}
/** The heading over `upNext`. */
export const upNextTitle = (steps: PlanStep[]) => (steps.some((s) => s.state === "next") ? "Coming up" : "This week");
