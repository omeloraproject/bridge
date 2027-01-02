import { dollars, isDate, isTime, longDate, moneyFor, SPONSOR_SHARE, BUTTON_MAX, type PaymentRow } from "./domain.ts";
import { addDays, daysBetween, type FundraiserState, type Position } from "./follow-up.ts";

/**
 * A shared event: we book one place, and many clubs sell tickets to it. Every club has its own page and its own money.
 * No database here, so tests can run it.
 */
export const EVENT_LABEL: Record<string, string> = { draft: "Not open yet", open: "Open", ended: "Finished", cancelled: "Cancelled" };

export type EventFacts = {
  title: string; description: string; buttonText: string | null; projectIds: string[]; eventDate: string; startTime: string | null; endTime: string | null; location: string | null; ticketName: string;
  priceCents: number; costCents: number; capacity: number | null; ticketsPerClub: number; ticketGoal: number; /** What we hope to sell across every club. */ ticketTarget?: number | null; minTickets: number | null; joinBy: string; /** The day each club has to tell us who's coming with it. */ advisorBy: string; decideBy: string | null; /** The day the venue wants its deposit. */ depositDue: string | null; waiverUrl: string | null; /** What people type as the group name on the venue's form. */ waiverGroup: string | null; cancellation: string;
};

/** What one ticket leaves for the project: the price, less Hack Club's share of all of it, less what the venue charges. */
export const perTicket = (priceCents: number, costCents: number) => Math.round(priceCents * (1 - SPONSOR_SHARE)) - costCents;
type Goal = { ticketTarget: number; ticketGoal: number; priceCents: number; costCents: number };
/** How many more tickets than the total goal it takes to keep what the goal earns once the sponsor's share is paid. */
export const extraForFee = (e: Goal) => Math.ceil((e.ticketTarget * (e.priceCents - e.costCents)) / perTicket(e.priceCents, e.costCents)) - e.ticketTarget;
/** What the total goal earns, and what it takes to cover the fee as well. */
export const goalLine = (e: Goal) => { const more = extraForFee(e), all = e.ticketTarget + more, clubs = e.ticketGoal > 0 ? Math.ceil(all / e.ticketGoal) : 0;
  return `Selling ${e.ticketTarget} tickets earns ${dollars(e.ticketTarget * (e.priceCents - e.costCents))} after the venue cost. To cover our fiscal sponsor's ${Math.round(SPONSOR_SHARE * 100)}% fee as well, sell ${more} more, for ${all} in total${clubs ? ` across ${clubs} ${clubs === 1 ? "club" : "clubs"}` : ""}. Payment processing fees are separate.`; };

/** A club leaves the event when its page is cancelled, and its tickets go back. */
export const isIn = (f: { status: string }) => f.status !== "cancelled";
/** What a club's fundraisers have collected. A cancelled page's money goes back to its buyers, so it was never raised. */
export const collectedBy = (fundraisers: { status: string; payments: PaymentRow[] }[]) => moneyFor(fundraisers.filter(isIn).flatMap((f) => f.payments)).collected;
/** Every club in the event is promised its full number of tickets, so clubs can't oversell the place between them. */
export const clubSpots = (e: Pick<EventFacts, "capacity" | "ticketsPerClub">, clubsIn: number) => (e.capacity === null ? null : Math.max(0, Math.floor(e.capacity / e.ticketsPerClub) - clubsIn));

/** Once the day has passed, only the venue's cost can still change, because the final bill often comes later. */
export const costOpen = (e: { status: string; eventDate: string }, today: string) => e.status === "ended" || (e.status === "open" && e.eventDate < today);

export type JoinState = "open" | "draft" | "late" | "full" | "over";
export function joinState(e: Pick<EventFacts, "capacity" | "ticketsPerClub" | "joinBy" | "eventDate"> & { status: string }, clubsIn: number, today: string): JoinState {
  if (e.status === "draft") return "draft";
  if (e.status !== "open" || e.eventDate < today) return "over";
  if (e.joinBy < today) return "late";
  return clubSpots(e, clubsIn) === 0 ? "full" : "open";
}
export const JOIN_CLOSED: Record<Exclude<JoinState, "open">, string> = {
  draft: "This event isn't open to clubs yet.", late: "Registration for this event has closed.", full: "All club spots have been filled.", over: "This event has ended.",
};

/** What has to be fixed before clubs can join. Pass the event as it was when it's already open: a registration deadline that has passed since then is fine, as long as nobody moves it. */
export function eventProblems(e: EventFacts, today: string, was?: Pick<EventFacts, "joinBy">): string[] {
  const out: string[] = [], need = (ok: unknown, message: string) => { if (!ok) out.push(message); };
  need(e.title.trim().length >= 4 && e.title.length <= 90, "Enter a name between 4 and 90 characters.");
  need(e.description.trim().length >= 40, "Add a sentence or two about the event.");
  need((e.buttonText ?? "").length <= BUTTON_MAX, `Button text must be ${BUTTON_MAX} characters or fewer.`);
  need(e.projectIds.length, "Select at least one project.");
  need(isDate(e.eventDate) && e.eventDate >= today, "Choose a date in the future.");
  need(e.startTime && isTime(e.startTime), "Add a start time.");
  need(!e.endTime || !e.startTime || e.endTime > e.startTime, "The end time must be after the start time.");
  need(e.location?.trim(), "Add a location.");
  need(e.ticketName.trim(), "Enter a ticket name.");
  need(e.priceCents >= 100, "Set a price of at least $1.");
  need(perTicket(e.priceCents, e.costCents) > 0, `At ${dollars(e.priceCents)} with ${dollars(e.costCents)} going to the venue, tickets wouldn't raise any funds. Please increase the price.`);
  need(e.ticketGoal > 0 && e.ticketsPerClub >= e.ticketGoal, "Each club's ticket limit must be at least as high as its ticket goal.");
  need(e.capacity === null || e.capacity >= e.ticketsPerClub, "The venue's capacity must cover at least one club's tickets.");
  need(e.capacity === null || !e.minTickets || e.minTickets <= e.capacity, "The minimum number of tickets is higher than the venue's capacity.");
  need(e.capacity === null || !e.ticketTarget || e.ticketTarget <= e.capacity, "The total ticket goal is higher than the venue's capacity.");
  need(isDate(e.joinBy) && (e.joinBy >= today || e.joinBy === was?.joinBy) && e.joinBy <= e.eventDate, "The registration deadline must be before the event.");
  need(isDate(e.advisorBy) && e.advisorBy <= e.eventDate, "The advisor details deadline must be before the event.");
  need(!isDate(e.advisorBy) || !isDate(e.joinBy) || e.joinBy <= e.advisorBy, "Advisor details can't be due before registration closes. Please choose an earlier registration deadline.");
  need(!e.decideBy || (isDate(e.decideBy) && e.decideBy <= e.eventDate), "The decision date must be before the event.");
  need(!e.depositDue || (isDate(e.depositDue) && e.depositDue <= e.eventDate), "The deposit deadline must be before the event.");
  need(!e.depositDue || e.joinBy <= e.depositDue, "Clubs can't join after the deposit is due. Please choose an earlier registration deadline.");
  need(!e.depositDue || !e.decideBy || e.decideBy <= e.depositDue, "The decision date must be before the deposit is due, so that you don't pay for a cancelled event.");
  need(!e.minTickets === !e.decideBy, "Enter both the minimum tickets and the decision date, or leave both blank.");
  need(e.cancellation.trim(), "Explain what happens if the event is cancelled.");
  return out;
}

/** Where the whole event stands against the fewest tickets it needs. Null when there's no such number. */
export function goNoGo(e: Pick<EventFacts, "minTickets" | "decideBy">, sold: number, today: string): { ok: boolean; line: string } | null {
  if (!e.minTickets || !e.decideBy) return null;
  const left = e.minTickets - sold, days = daysBetween(today, e.decideBy);
  if (left <= 0) return { ok: true, line: `You've reached the ${e.minTickets} tickets needed to go ahead.` };
  const tickets = left === 1 ? "ticket" : "tickets", short = `You're ${left} ${tickets} short of ${e.minTickets}.`;
  return { ok: false, line: days < 0 ? `${longDate(e.decideBy)} has passed. ${short} Please decide whether to go ahead or cancel.` : days === 0 ? `Decide today. ${short}` : `${left} more ${tickets} by ${longDate(e.decideBy)} to go ahead.` };
}

/** Selling, but nobody has bought in this long. */
export const QUIET_AFTER = 5;
/** Why a club needs you, or null when it's fine. `lastSale` is the day of its latest payment. */
export function clubTrouble(p: Position, f: FundraiserState, lastSale: string | null, today: string): string | null {
  const days = (since: string) => { const n = Math.max(0, daysBetween(since, today)); return n === 0 ? "today" : n === 1 ? "1 day" : `${n} days`; };
  const waiting = (what: string) => (daysBetween(p.since, today) < 2 ? null : `${what} for ${days(p.since)}`);
  switch (p.stage) {
    case "stopped": return "Advisor withdrew approval";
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

/** Days to start from, so nobody has to work backward from the event: clubs join, then name their advisors, then we decide, then we pay the deposit. */
export const startingDates = (eventDate: string) => ({ joinBy: addDays(eventDate, -11), advisorBy: addDays(eventDate, -7), decideBy: addDays(eventDate, -4), depositDue: addDays(eventDate, -3) });

/** Where a club is with its school, for staff. */
export const APPROVAL: Record<string, string> = { yes: "School approved", asking: "Seeking school approval", "not-asked": "Hasn't requested advisor approval yet" };

/** Everything one club does for the event, in order, with what's already done. */
export function eventSteps(f: Pick<FundraiserState, "status" | "eventDate" | "event" | "photosSent" | "feedbackSent">, club: { highSchool: boolean; /** We know who's coming with them. */ named: boolean; block: "school" | "advisor" | "stopped" | null }, today: string): { title: string; text: string; done: boolean; /** Shown instead of "Done". */ side?: string }[] {
  const live = f.status === "published" || f.status === "ended", over = f.status === "ended" || (!!f.eventDate && f.eventDate < today), { sold, goal, where, advisorBy } = f.event ?? { sold: 0, goal: 0, where: "", advisorBy: "" }, hs = club.highSchool, by = advisorBy ? `By ${longDate(advisorBy)}.` : "";
  const named = { title: hs ? "Add your advisor" : "Add your group lead", text: club.named ? "We have their details." : `${by} We're happy to help if you're still looking.`.trim(), done: club.named };
  return [
    { title: "Sign up", text: "Your spot is saved.", done: true },
    ...(hs ? [named, { title: "Get advisor approval", text: "It takes about a minute, and your page will open automatically once they approve.", done: live || !["advisor", "stopped"].includes(club.block ?? "") }]
      : [{ title: "Open your page", text: club.block === "school" ? "Let us know once your school approves." : "Publish your page when you're ready.", done: live }, named]),
    { title: `Sell ${goal} tickets`, text: over ? `Your club sold ${sold}.` : `${sold} sold so far.`, done: over || sold >= goal, ...(over && sold < goal ? { side: "Ended" } : {}) },
    { title: "Bring your group", text: [f.eventDate && longDate(f.eventDate), where].filter(Boolean).join(", "), done: over },
    { title: "Share your photos", text: f.photosSent ? "We've received them. Thank you!" : f.feedbackSent ? "Thank you for your feedback. We'd love to see a photo as well." : "We'll email you a link the day after the event.", done: !!f.photosSent },
  ];
}
