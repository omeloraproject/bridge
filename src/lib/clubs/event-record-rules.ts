import { costsOf, moneyFor, type CostRow, type PaymentRow } from "./domain.ts";
import { isIn, perTicket } from "./event-rules.ts";
import { keptOnline } from "./project-money.ts";

/** What Bridge writes in Airtable about a shared event. No database here, so the tests can check it. */
export type Fields = Record<string, unknown>;
type Event = { title: string; status: string; eventDate: string; location: string | null; projectIds: string[]; ticketTarget: number | null; priceCents: number; costCents: number };
type Club = { teamId: string; projectId: string; airtableId: string | null; status: string; unitCostCents: number; payments: (PaymentRow & { lines: { itemId: string | null; quantity: number }[] })[]; costs: CostRow[]; came: number };
/** What Bridge wrote last time, kept on the record itself. It's how a later run tells its own values from a person's, and finishes an edit Airtable missed. */
type Saved = { name?: string; projects?: string[]; clubs?: string[]; pages?: string[]; goal?: number | null; came?: number; cameBy?: Record<string, number>; /** Bridge set Money Status to Received, rather than a person. */ received?: boolean };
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

const nameOf = (e: { title: string; eventDate: string }) => `${e.title} ${e.eventDate.slice(0, 4)}`;

/** The event's record and each club's, from what's in Airtable now. */
export function eventRecords(e: Event, clubs: Club[], now: Fields = {}, pagesNow: Map<string, Fields> = new Map(), today = "") {
  // Money from a page that was cancelled goes back to its buyers, so it isn't counted as raised.
  const inIt = clubs.filter(isIn), live = inIt.filter((c) => c.airtableId), money = moneyFor(inIt.flatMap((c) => c.payments), inIt.flatMap(costsOf)), kept = keptOnline(clubs), last = lastSaved(now);
  const cameBy: Record<string, number> = {}, pages = new Map<string, Fields>(); let total = 0;
  for (const [i, c] of clubs.entries()) {
    if (!c.airtableId) { if (isIn(c)) total += c.came; continue; }
    const count = headcount(pagesNow.get(c.airtableId)?.["People Who Came"], last.cameBy?.[c.airtableId], c.came);
    if (count.last !== undefined) cameBy[c.airtableId] = count.last;
    if (isIn(c)) total += count.value;
    pages.set(c.airtableId, { "Collected Online": isIn(c) ? moneyFor(c.payments).collected / 100 : 0, "Kept Online": kept[i] / 100, ...count.write });
  }
  const name = nameOf(e), ids = (from: Club[]) => from.flatMap((c) => c.airtableId ?? []), came = headcount(now["People Who Came"], last.came, total);
  const projects = live.length ? [...new Set(live.map((c) => c.projectId))] : e.projectIds, teams = live.map((c) => c.teamId);
  // The goal is what we planned to keep, after the venue and our sponsor's share. Once the day has passed it stays, so the final bill changes what we kept and not what we hoped for.
  const planned = e.ticketTarget ? (e.ticketTarget * perTicket(e.priceCents, e.costCents)) / 100 : null, over = e.status !== "open" || (!!today && e.eventDate < today), goal = over && last.goal !== undefined ? last.goal : planned;
  // Cash someone added has to be confirmed by a person, even if Bridge had already marked the online money as received.
  const cash = typeof now["Other Money"] === "number" && now["Other Money"] > 0, status = now["Money Status"], allIn = e.status === "ended" && money.collected > 0 && inIt.every((c) => c.payments.every((p) => p.settledAt || p.refundedCents >= p.grossCents));
  const ours = status === "Received" && !!last.received, arrived = !status && allIn && !cash;
  const saved: Saved = { name, projects, clubs: teams, pages: ids(live), goal, ...(arrived || (ours && !cash) ? { received: true } : {}), ...(came.last === undefined ? {} : { came: came.last }), cameBy };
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
    ...(arrived ? { "Money Status": "Received" } : ours && cash ? { "Money Status": "Reported" } : {}),
    ...came.write, [SAVED]: JSON.stringify(saved),
  };
  return { event, pages };
}

/** The words that tell one fundraiser from another. "Ice Skating Fundraiser 2027" is about ice and skating. */
const COMMON = ["the", "and", "for", "our", "with", "fundraiser", "fundraisers", "fundraising", "event", "night", "day", "sale", "club", "clubs"];
const nameWords = (s: unknown) => [...new Set(String(s ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !COMMON.includes(w)))];
const alike = (a: unknown, b: unknown) => { const [x, y] = [nameWords(a), nameWords(b)], shared = x.filter((w) => y.includes(w)).length; return shared > 0 && shared * 2 >= Math.min(x.length, y.length); };
/** A record someone made by hand for what looks like the same event. With both, its money would be counted twice. The likeliest comes first, but any other row that day is worth a look, because a hurried one often has an unrelated name and no club or project. One that names other projects and other clubs is someone else's. */
export function twinOf<R extends { fields: Fields }>(rows: R[], e: { title: string; eventDate: string; projectIds: string[] }, teamIds: string[]): { row: R; likely: boolean } | null {
  const sameDay = rows.filter(({ fields: f }) => !f["Bridge Event"] && f["Start Date"] === e.eventDate && f.Status !== "Canceled");
  const likely = sameDay.find(({ fields: f }) => list(f.Projects).some((p) => e.projectIds.includes(p)) || list(f.Clubs).some((c) => teamIds.includes(c)) || alike(f["Fundraiser Name"], e.title));
  const row = likely ?? sameDay.find(({ fields: f }) => !list(f.Projects).length || !list(f.Clubs).length);
  return row ? { row, likely: !!likely } : null;
}

/** Whether Airtable is missing something staff would act on. Online sales reach it once a day, so while an event is selling only its details are compared. */
export const isBehind = (e: Pick<Event, "title" | "status" | "eventDate" | "location" | "projectIds">, /** Clubs in it with a record of their own. */ teamIds: string[], collectedCents: number, row: Fields) => row.Status !== (STATUS[e.status] ?? "Active") || row["Start Date"] !== e.eventDate || (!!e.location && row.Location !== e.location)
  || lastSaved(row).name !== nameOf(e) || !same(lastSaved(row).clubs, teamIds) || (!teamIds.length && !same(lastSaved(row).projects, e.projectIds)) || (e.status !== "open" && Math.round(Number(row["Money Raised"] ?? 0) * 100) !== collectedCents);

const same = (a: unknown, b: unknown) => (Array.isArray(b) ? [...list(a)].sort().join() === [...list(b)].sort().join() : (a ?? null) === b);
/** Only the fields that are different, so Airtable's history isn't filled with edits that changed nothing. */
export const whatChanged = (now: Fields, next: Fields): Fields => Object.fromEntries(Object.entries(next).filter(([k, v]) => !same(now[k], v)));
