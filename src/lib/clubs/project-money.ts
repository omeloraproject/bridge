import { costsOf, moneyFor, type CostRow, type PaymentRow } from "./domain.ts";
import { isIn } from "./event-rules.ts";

/**
 * One set of rules for what was raised and what's left, so Bridge and Airtable always give the same answer. Airtable's own
 * formulas are described in docs/phase-2/architecture.md. No database here, so the tests can check it.
 */
type Paid = { status: string; unitCostCents: number; costs: CostRow[]; payments: (PaymentRow & { lines: { itemId: string | null; quantity: number }[] })[] };

/**
 * What each club in one event leaves for its project, in the order given. Our sponsor's share is worked out once for the whole
 * event, so rounding it for each club could lose a cent. The spare cents go to the clubs whose share was rounded down the most.
 */
export function keptOnline(clubs: Paid[]): number[] {
  const each = clubs.map((c) => (isIn(c) ? moneyFor(c.payments, costsOf(c)) : null)), base = each.map((m) => (m ? Math.max(0, m.collected - m.fees) : 0));
  const inIt = clubs.filter(isIn), sponsor = moneyFor(inIt.flatMap((c) => c.payments)).sponsor, all = base.reduce((n, x) => n + x, 0);
  const exact = base.map((x) => (all ? (sponsor * x) / all : 0)), share = exact.map(Math.floor), spare = sponsor - share.reduce((n, x) => n + x, 0);
  if (all) exact.map((x, i) => ({ i, left: x - share[i] })).sort((a, b) => b.left - a.left || a.i - b.i).slice(0, spare).forEach(({ i }) => { share[i]++; });
  return each.map((m, i) => (m ? m.collected - m.fees - m.costs - share[i] : 0));
}
/** The same for any list of fundraisers, by ID. Pass every club in an event, or its shares can't be worked out. */
export function keptById(all: (Paid & { id: string; sharedEventId: string | null })[]) {
  const groups = new Map<string, typeof all>(), out = new Map<string, number>();
  for (const f of all) { const key = f.sharedEventId ?? `own:${f.id}`; groups.set(key, [...(groups.get(key) ?? []), f]); }
  for (const group of groups.values()) keptOnline(group).forEach((cents, i) => out.set(group[i].id, cents));
  return out;
}
/** Money with the kept amount worked out across the event, and the sponsor's share to match. */
export const withKept = <M extends { collected: number; fees: number; costs: number }>(m: M, net: number) => ({ ...m, net, sponsor: m.collected - m.fees - m.costs - net });

type Row = { id: string; fields: Record<string, unknown> };
/** Money that's only in Airtable: a fundraiser someone entered by hand, or cash and costs added to one Bridge runs. */
export type Line = {
  id: string; table: "Fundraisers" | "Team Fundraisers"; name: string; date: string; /** Null when it's for several projects, or none, so it can't be credited to one. */ projectId: string | null;
  cents: number; /** Null until someone fills them in. */ costs: number | null; /** We've seen the money arrive. */ received: boolean; /** Bridge runs it, so its online money is counted from the payments. */ bridge: boolean; finished: boolean;
};
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []), text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const cents = (v: unknown) => (typeof v === "number" ? Math.round(v * 100) : 0), sum = (list: number[]) => list.reduce((n, x) => n + x, 0);

/**
 * `counted` is what Bridge already counts for a Team Fundraisers record, from payments, donations or the club's report. It
 * comes off, so the same money is never counted twice. `online` has the records whose payments are in Bridge.
 */
export function airtableLines(fundraisers: Row[], pages: Row[], counted: Map<string, number>, online: Set<string>): Line[] {
  const byId = new Map(pages.map((p) => [p.id, p])), already = (id: string) => counted.get(id) ?? 0, cash = (p: Row) => cents(p.fields["Money Collected"]);
  // Airtable's Club Total. An older page's report and its Money Collected are the same money.
  const total = (p: Row) => (online.has(p.id) ? already(p.id) + cash(p) : Math.max(already(p.id), cash(p)));
  const lines = fundraisers.filter((r) => r.fields.Status !== "Canceled").flatMap((r): Line[] => {
    const f = r.fields, projects = ids(f.Projects), several = projects.length !== 1, bridge = !!text(f["Bridge Event"]), clubs = ids(f["Team Fundraisers"]).flatMap((id) => byId.get(id) ?? []);
    const here = cents(f["Other Money"]) + (bridge ? 0 : cents(f["Money Raised"])), spent = typeof f["Money Spent"] === "number", other = cents(f["Other Costs"]);
    // With one project, the fundraiser's own total counts and its clubs' don't. With several, each club's counts toward its own project.
    const taken = several ? sum(clubs.map(bridge ? cash : total)) : bridge ? 0 : sum(clubs.map((p) => already(p.id)));
    const costs = bridge ? other : spent ? Math.max(0, cents(f["Money Spent"]) + other - (several ? sum(clubs.map((p) => cents(p.fields["Money Spent"]))) : 0)) : null, left = Math.max(0, here - taken);
    return left || costs ? [{ id: r.id, table: "Fundraisers", name: text(f["Fundraiser Name"]) || "Untitled", date: text(f["Start Date"]), projectId: several ? null : projects[0], cents: left, costs, received: f["Money Status"] === "Received", bridge, finished: f.Status === "Completed" }] : [];
  });
  const parents = (id: string) => fundraisers.filter((r) => ids(r.fields["Team Fundraisers"]).includes(id));
  return [...lines, ...pages.flatMap((p): Line[] => {
    const on = parents(p.id), left = total(p) - already(p.id);
    if (left <= 0 || sum(on.map((r) => ids(r.fields.Projects).length)) === 1) return [];
    return [{ id: p.id, table: "Team Fundraisers", name: text(p.fields.Name) || "A club", date: text(p.fields["Fundraiser Date"]) || text(on[0]?.fields["Start Date"]), projectId: ids(p.fields["Linked Project"])[0] ?? null, cents: left, costs: typeof p.fields["Money Spent"] === "number" ? cents(p.fields["Money Spent"]) : null, received: on.some((r) => r.fields["Money Status"] === "Received"), bridge: false, finished: false }];
  })];
}
/** Like Money Kept in Airtable: nothing until the costs are filled in. What Bridge runs always has its costs. */
export const keptOf = (l: Line) => (l.bridge ? (l.received ? l.cents : 0) - (l.costs ?? 0) : l.received && l.costs !== null ? l.cents - l.costs : 0);
/** What a list of them adds to a total. Money we haven't confirmed stays apart. */
export const addUp = (lines: Line[]) => ({
  raised: sum(lines.map((l) => (l.received ? l.cents : 0))), reported: sum(lines.map((l) => (l.received ? 0 : l.cents))), kept: sum(lines.map(keptOf)),
  /** Received, but nobody has said what it cost. */ uncosted: lines.filter((l) => l.received && l.costs === null),
});
