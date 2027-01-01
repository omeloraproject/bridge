import { costsOf, moneyFor, type CostRow, type PaymentRow } from "./domain.ts";
import { isIn } from "./event-rules.ts";

/** What Bridge writes in Airtable about a shared event. No database here, so the tests can check it. */
export type Fields = Record<string, unknown>;
type Event = { title: string; status: string; eventDate: string; location: string | null; projectIds: string[]; ticketTarget: number | null; priceCents: number; costCents: number };
type Club = { teamId: string; projectId: string; airtableId: string | null; status: string; unitCostCents: number; payments: (PaymentRow & { lines: { itemId: string | null; quantity: number }[] })[]; costs: CostRow[]; came: number };
/** What Bridge wrote last time, kept on the record itself. It's how a later run tells its own values from a person's, and finishes an edit Airtable missed. */
type Saved = { name?: string; projects?: string[]; clubs?: string[]; pages?: string[]; goal?: number | null; came?: number; cameBy?: Record<string, number> };
export const SAVED = "Bridge Last Saved";

const STATUS: Record<string, string> = { open: "Active", ended: "Completed", cancelled: "Canceled" };
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const lastSaved = (now: Fields): Saved => { try { const s: unknown = JSON.parse(String(now[SAVED] ?? "")); return s && typeof s === "object" ? (s as Saved) : {}; } catch { return {}; } };
/** Ours, plus anything a person linked by hand that Bridge doesn't know about. */
const merge = (existing: unknown, known: string[], ours: string[]) => [...new Set([...list(existing).filter((x) => !known.includes(x)), ...ours])];
/** A count someone typed stays when it's higher than the door list, which only knows who was checked in. */
function headcount(now: unknown, last: number | undefined, came: number) {
  const typed = typeof now === "number" && now !== last && now > came;
  return typed ? { value: now as number, last, write: {} } : { value: came, last: came || last !== undefined ? came : undefined, write: came || last ? { "People Who Came": came || null } : {} };
}

/** The event's record and each club's, from what's in Airtable now. */
export function eventRecords(e: Event, clubs: Club[], now: Fields = {}, pagesNow: Map<string, Fields> = new Map()) {
  // Money from a page that was cancelled goes back to its buyers, so it isn't counted as raised.
  const inIt = clubs.filter(isIn), live = inIt.filter((c) => c.airtableId), money = moneyFor(inIt.flatMap((c) => c.payments), inIt.flatMap(costsOf)), last = lastSaved(now);
  const cameBy: Record<string, number> = {}, pages = new Map<string, Fields>(); let total = 0;
  for (const c of clubs) {
    if (!c.airtableId) { if (isIn(c)) total += c.came; continue; }
    const count = headcount(pagesNow.get(c.airtableId)?.["People Who Came"], last.cameBy?.[c.airtableId], c.came);
    if (count.last !== undefined) cameBy[c.airtableId] = count.last;
    if (isIn(c)) total += count.value;
    pages.set(c.airtableId, { "Collected Online": isIn(c) ? moneyFor(c.payments).collected / 100 : 0, ...count.write });
  }
  const name = `${e.title} ${e.eventDate.slice(0, 4)}`, ids = (from: Club[]) => from.flatMap((c) => c.airtableId ?? []), came = headcount(now["People Who Came"], last.came, total);
  const projects = live.length ? [...new Set(live.map((c) => c.projectId))] : e.projectIds, teams = live.map((c) => c.teamId), goal = e.ticketTarget ? (e.ticketTarget * (e.priceCents - e.costCents)) / 100 : null;
  const saved: Saved = { name, projects, clubs: teams, pages: ids(live), goal, ...(came.last === undefined ? {} : { came: came.last }), cameBy };
  const event: Fields = {
    // Bridge names it, and renames it with the event, until someone gives it a name of their own.
    ...(!now["Fundraiser Name"] || now["Fundraiser Name"] === last.name ? { "Fundraiser Name": name } : {}),
    Status: STATUS[e.status] ?? "Active", "Start Date": e.eventDate, "End Date": e.eventDate, ...(e.location ? { Location: e.location } : {}),
    Projects: merge(now.Projects, [...e.projectIds, ...(last.projects ?? [])], projects),
    Clubs: merge(now.Clubs, [...clubs.map((c) => c.teamId), ...(last.clubs ?? [])], teams),
    "Team Fundraisers": merge(now["Team Fundraisers"], [...ids(clubs), ...(last.pages ?? [])], ids(live)),
    ...(goal !== null ? { Goal: goal } : last.goal && now.Goal === last.goal ? { Goal: null } : {}),
    // Spent is everything that comes off, so Money Kept in Airtable is "For the projects" here, plus any cash added by hand.
    "Money Raised": money.collected / 100, "Money Spent": (money.fees + money.sponsor + money.costs) / 100,
    ...(e.status === "ended" && money.collected > 0 && !now["Money Status"] && inIt.every((c) => c.payments.every((p) => p.settledAt || p.refundedCents >= p.grossCents)) ? { "Money Status": "Received" } : {}),
    ...came.write, [SAVED]: JSON.stringify(saved),
  };
  return { event, pages };
}

/** A record someone made by hand for what looks like the same event. With both, its money would be counted twice. */
export const twinOf = <R extends { fields: Fields }>(rows: R[], e: { eventDate: string; projectIds: string[] }, teamIds: string[]) => rows.find(({ fields: f }) => !f["Bridge Event"] && f["Start Date"] === e.eventDate && f.Status !== "Canceled" && (list(f.Projects).some((p) => e.projectIds.includes(p)) || list(f.Clubs).some((c) => teamIds.includes(c)))) ?? null;

const same = (a: unknown, b: unknown) => (Array.isArray(b) ? [...list(a)].sort().join() === [...list(b)].sort().join() : (a ?? null) === b);
/** Only the fields that are different, so Airtable's history isn't filled with edits that changed nothing. */
export const whatChanged = (now: Fields, next: Fields): Fields => Object.fromEntries(Object.entries(next).filter(([k, v]) => !same(now[k], v)));
