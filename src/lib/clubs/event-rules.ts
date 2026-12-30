import { dollars, isDate, isTime, longDate, SPONSOR_SHARE, BUTTON_MAX } from "./domain.ts";
import { addDays, daysBetween, type FundraiserState, type Position } from "./follow-up.ts";

/**
 * A shared event: we book one place, and many clubs sell tickets to it. Every club has its own page and its own money.
 * No database here, so tests can run it.
 */
export const EVENT_LABEL: Record<string, string> = { draft: "Not open yet", open: "Open", ended: "Finished", cancelled: "Cancelled" };

export type EventFacts = {
  title: string; description: string; buttonText: string | null; projectIds: string[]; eventDate: string; startTime: string | null; endTime: string | null; location: string | null; ticketName: string;
  priceCents: number; costCents: number; capacity: number | null; ticketsPerClub: number; ticketGoal: number; minTickets: number | null; joinBy: string; /** The day each club has to tell us who's coming with it. */ advisorBy: string; decideBy: string | null; /** The day the venue wants its deposit. */ depositDue: string | null; waiverUrl: string | null; cancellation: string;
};

/** What one ticket leaves for the project: the price, less Hack Club's share of all of it, less what the venue charges. */
export const perTicket = (priceCents: number, costCents: number) => Math.round(priceCents * (1 - SPONSOR_SHARE)) - costCents;
/** The fewest tickets that raise this much. Null when a ticket doesn't make anything. */
export const ticketsFor = (goalCents: number, priceCents: number, costCents: number) => { const each = perTicket(priceCents, costCents); return each > 0 ? Math.ceil(goalCents / each) : null; };

/** A club leaves the event when its page is cancelled, and its tickets go back. */
export const isIn = (f: { status: string }) => f.status !== "cancelled";
/** Every club in the event is promised its full number of tickets, so clubs can't oversell the place between them. */
export const clubSpots = (e: Pick<EventFacts, "capacity" | "ticketsPerClub">, clubsIn: number) => (e.capacity === null ? null : Math.max(0, Math.floor(e.capacity / e.ticketsPerClub) - clubsIn));

export type JoinState = "open" | "draft" | "late" | "full" | "over";
export function joinState(e: Pick<EventFacts, "capacity" | "ticketsPerClub" | "joinBy" | "eventDate"> & { status: string }, clubsIn: number, today: string): JoinState {
  if (e.status === "draft") return "draft";
  if (e.status !== "open" || e.eventDate < today) return "over";
  if (e.joinBy < today) return "late";
  return clubSpots(e, clubsIn) === 0 ? "full" : "open";
}
export const JOIN_CLOSED: Record<Exclude<JoinState, "open">, string> = {
  draft: "This event isn't open to clubs yet.", late: "The last day to join has passed.", full: "Every club spot is taken.", over: "This event is over.",
};

/** What has to be fixed before clubs can join. */
export function eventProblems(e: EventFacts, today: string): string[] {
  const out: string[] = [], need = (ok: unknown, message: string) => { if (!ok) out.push(message); };
  need(e.title.trim().length >= 4 && e.title.length <= 90, "Give it a name between 4 and 90 characters.");
  need(e.description.trim().length >= 40, "Write a sentence or two about the event.");
  need((e.buttonText ?? "").length <= BUTTON_MAX, `Keep the button to ${BUTTON_MAX} letters or fewer.`);
  need(e.projectIds.length, "Pick at least one project.");
  need(isDate(e.eventDate) && e.eventDate >= today, "Pick a day that hasn't passed.");
  need(e.startTime && isTime(e.startTime), "Add a start time.");
  need(!e.endTime || !e.startTime || e.endTime > e.startTime, "The end time has to be after the start time.");
  need(e.location?.trim(), "Say where it is.");
  need(e.ticketName.trim(), "Name the ticket.");
  need(e.priceCents >= 100, "Set a price of at least $1.");
  need(perTicket(e.priceCents, e.costCents) > 0, `At ${dollars(e.priceCents)} with ${dollars(e.costCents)} going to the venue, a ticket raises nothing. Raise the price.`);
  need(e.ticketGoal > 0 && e.ticketsPerClub >= e.ticketGoal, "A club has to be able to sell at least as many tickets as you ask it to.");
  need(e.capacity === null || e.capacity >= e.ticketsPerClub, "The place has to fit at least one club's tickets.");
  need(e.capacity === null || !e.minTickets || e.minTickets <= e.capacity, "You need more tickets than the place can hold.");
  need(isDate(e.joinBy) && e.joinBy >= today && e.joinBy <= e.eventDate, "The last day to join has to be before the event.");
  need(isDate(e.advisorBy) && e.advisorBy <= e.eventDate, "Advisor details have to be due before the event.");
  need(!e.decideBy || (isDate(e.decideBy) && e.decideBy <= e.eventDate), "The day you decide has to be before the event.");
  need(!e.depositDue || (isDate(e.depositDue) && e.depositDue <= e.eventDate), "The deposit has to be due before the event.");
  need(!e.depositDue || e.joinBy <= e.depositDue, "Clubs can't join after the deposit is due. Move the last day to join earlier.");
  need(!e.depositDue || !e.decideBy || e.decideBy <= e.depositDue, "Decide before the deposit is due, so you don't pay for an event you cancel.");
  need(!e.minTickets === !e.decideBy, "Add both the fewest tickets you need and the day you'll decide, or leave both empty.");
  need(e.cancellation.trim(), "Say what happens if it's cancelled.");
  return out;
}

/** Where the whole event stands against the fewest tickets it needs. Null when there's no such number. */
export function goNoGo(e: Pick<EventFacts, "minTickets" | "decideBy">, sold: number, today: string): { ok: boolean; line: string } | null {
  if (!e.minTickets || !e.decideBy) return null;
  const left = e.minTickets - sold, days = daysBetween(today, e.decideBy);
  if (left <= 0) return { ok: true, line: `You have the ${e.minTickets} tickets you need to go ahead.` };
  const tickets = left === 1 ? "ticket" : "tickets", short = `You're ${left} ${tickets} short of ${e.minTickets}.`;
  return { ok: false, line: days < 0 ? `${longDate(e.decideBy)} has passed. ${short} Go ahead or cancel.` : days === 0 ? `Decide today. ${short}` : `${left} more ${tickets} by ${longDate(e.decideBy)} to go ahead.` };
}

/** Selling, but nobody has bought in this long. */
export const QUIET_AFTER = 5;
/** Why a club needs you, or null when it's fine. `lastSale` is the day of its latest payment. */
export function clubTrouble(p: Position, f: FundraiserState, lastSale: string | null, today: string): string | null {
  const days = (since: string) => { const n = Math.max(0, daysBetween(since, today)); return n === 0 ? "today" : n === 1 ? "1 day" : `${n} days`; };
  const waiting = (what: string) => (daysBetween(p.since, today) < 2 ? null : `${what} for ${days(p.since)}`);
  switch (p.stage) {
    case "stopped": return "Advisor said stop";
    case "no-advisor": return f.event?.advisorBy && daysBetween(today, f.event.advisorBy) <= 3 ? `No advisor yet. Details ${today > f.event.advisorBy ? "were" : "are"} due ${longDate(f.event.advisorBy)}` : null;
    case "with-advisor": return waiting("Waiting on its advisor");
    case "with-school": return waiting("Waiting on its school");
    case "ready": return waiting("Approved but not live");
    case "live": {
      const since = lastSale ?? f.publishedOn ?? today, quiet = daysBetween(since, today) >= QUIET_AFTER;
      return quiet && (f.event?.sold ?? 0) < (f.event?.goal ?? 0) ? (lastSale ? `No sales for ${days(since)}` : `Live for ${days(since)} with no sales`) : null;
    }
    default: return null;
  }
}

/** Days to start from, so nobody has to work backward from the event. Clubs can join until two days before, or until the deposit is due if that's sooner. */
export const startingDates = (eventDate: string) => { const depositDue = addDays(eventDate, -3); return { depositDue, advisorBy: addDays(eventDate, -7), joinBy: [addDays(eventDate, -2), depositDue].sort()[0], decideBy: addDays(eventDate, -4) }; };

/** Where a club is with its school, for staff. */
export const APPROVAL: Record<string, string> = { yes: "School approved", asking: "Seeking school approval", "not-asked": "Hasn't asked its advisor yet" };

/** Everything one club does for the event, in order, with what's already done. */
export function eventSteps(f: Pick<FundraiserState, "status" | "eventDate" | "event">, club: { highSchool: boolean; /** We know who's coming with them. */ named: boolean; block: "school" | "advisor" | "stopped" | null }, today: string): { title: string; text: string; done: boolean }[] {
  const live = f.status === "published" || f.status === "ended", over = f.status === "ended" || (!!f.eventDate && f.eventDate < today), { sold, goal, where, advisorBy } = f.event ?? { sold: 0, goal: 0, where: "", advisorBy: "" }, hs = club.highSchool, by = advisorBy ? `By ${longDate(advisorBy)}.` : "";
  const named = { title: hs ? "Add your advisor" : "Tell us who's leading your group", text: club.named ? "We have their details." : `${by} We'll help if you need it.`.trim(), done: club.named };
  return [
    { title: "Sign up", text: "Your spot is saved.", done: true },
    ...(hs ? [named, { title: "Get your advisor's yes", text: "It takes them about a minute. Your page opens by itself when they do.", done: live || !["advisor", "stopped"].includes(club.block ?? "") }]
      : [{ title: "Open your page", text: club.block === "school" ? "Tell us once your school approves." : "Press Publish when you're ready.", done: live }, named]),
    { title: `Sell ${goal} tickets`, text: `${sold} sold so far.`, done: sold >= goal },
    { title: "Bring your group", text: [f.eventDate && longDate(f.eventDate), where].filter(Boolean).join(", "), done: over },
    { title: "Send us a photo", text: "Reply to any of our emails with one or two from the event.", done: false },
  ];
}
