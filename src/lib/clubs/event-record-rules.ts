import { costsOf, moneyFor, type CostRow, type PaymentRow } from "./domain.ts";
import { isIn } from "./event-rules.ts";

/** What Bridge writes in Airtable about a shared event. No database here, so the tests can check it. */
type Fields = Record<string, unknown>;
type Event = { title: string; status: string; eventDate: string; location: string | null; projectIds: string[]; ticketTarget: number | null; priceCents: number; costCents: number };
type Club = { teamId: string; projectId: string; airtableId: string | null; status: string; unitCostCents: number; payments: (PaymentRow & { lines: { itemId: string | null; quantity: number }[] })[]; costs: CostRow[]; came: number };

const STATUS: Record<string, string> = { open: "Active", ended: "Completed", cancelled: "Canceled" };
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
/** The name a record starts with. People can change it, and then Bridge leaves it alone. */
export const recordName = (e: { title: string; eventDate: string }) => `${e.title} ${e.eventDate.slice(0, 4)}`;
/** Ours, plus anything a person linked by hand that Bridge doesn't know about. */
const merge = (existing: unknown, known: string[], ours: string[]) => [...new Set([...list(existing).filter((x) => !known.includes(x)), ...ours])];

/** `was` is the event before an edit, so its old name and the projects it no longer helps can be taken off. */
export function eventFields(e: Event, clubs: Club[], now: Fields = {}, was?: Pick<Event, "title" | "eventDate" | "projectIds">): Fields {
  // Money from a page that was cancelled goes back to its buyers, so it isn't counted as raised.
  const inIt = clubs.filter(isIn), live = inIt.filter((c) => c.airtableId), money = moneyFor(inIt.flatMap((c) => c.payments), inIt.flatMap(costsOf)), came = inIt.reduce((n, c) => n + c.came, 0);
  const projects = [...new Set(live.map((c) => c.projectId))], ids = (list: Club[]) => list.flatMap((c) => c.airtableId ?? []);
  return {
    Status: STATUS[e.status] ?? "Active", "Start Date": e.eventDate, "End Date": e.eventDate, ...(e.location ? { Location: e.location } : {}),
    ...(was && now["Fundraiser Name"] === recordName(was) ? { "Fundraiser Name": recordName(e) } : {}),
    Projects: merge(now.Projects, [...e.projectIds, ...(was?.projectIds ?? [])], projects.length ? projects : e.projectIds),
    Clubs: merge(now.Clubs, clubs.map((c) => c.teamId), live.map((c) => c.teamId)),
    "Team Fundraisers": merge(now["Team Fundraisers"], ids(clubs), ids(live)),
    ...(e.ticketTarget ? { Goal: (e.ticketTarget * (e.priceCents - e.costCents)) / 100 } : {}),
    // Spent is everything that comes off, so Money Kept in Airtable is the same number as "For the projects" here.
    "Money Raised": money.collected / 100, "Money Spent": (money.fees + money.sponsor + money.costs) / 100,
    // Nobody checked in may only mean the door list wasn't used, so a count typed by hand stays.
    ...(came ? { "People Who Came": came } : {}),
  };
}

export const pageFields = (collectedCents: number, came: number): Fields => ({ "Collected Online": collectedCents / 100, ...(came ? { "People Who Came": came } : {}) });

const same = (a: unknown, b: unknown) => (Array.isArray(b) ? [...list(a)].sort().join() === [...list(b)].sort().join() : a === b);
/** Only the fields that are different, so Airtable's history isn't filled with edits that changed nothing. */
export const whatChanged = (now: Fields, next: Fields): Fields => Object.fromEntries(Object.entries(next).filter(([k, v]) => !same(now[k], v)));
