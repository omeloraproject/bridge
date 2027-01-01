import { dollars, longDate, shortDate } from "./domain.ts";
import { addDays, CHECK_BACK, daysBetween } from "./follow-up.ts";

/**
 * Clubs in a project that isn't taking sign-ups anymore, such as the holiday projects: what each one still owes us, what
 * to ask, and whether it's late. No database here, so tests can run it.
 */
export type ClosingClub = {
  teamId: string; participationId: string; name: string; first: string; /** Who to message. */ contact?: string; idea: string; /** The day of the fundraiser. */ date: string;
  reportedCents: number; /** Donations matched to it. */ gotCents: number; /** It says it sent the money. */ sent: boolean; /** Staff saw the money arrive. */ arrived: boolean;
  contactedOn: string | null; /** What staff wrote down to do next. */ note: { text: string; on: string };
};
export type Closing = ClosingClub & { stage: "done" | "money" | "result" | "planned" | "date"; line: string; next: string; on: string; message: string; settled: boolean; late: boolean };

/** Two weeks after a fundraiser, its result and money should be in. */
export const LATE_AFTER = 14;
/** The day we start asking the holiday clubs. */
export const CLOSE_OUT_FROM = "2027-01-04";

export function closing(c: ClosingClub, day: string): Closing {
  const settled = c.arrived || (c.reportedCents > 0 && c.gotCents >= c.reportedCents), idea = /\bTBD\b/i.test(c.idea) ? "" : c.idea, hi = `Hi${c.first ? ` ${c.first}` : ""}!`, money = dollars(c.reportedCents), rest = dollars(c.reportedCents - c.gotCents);
  const [stage, line, ask, message]: [Closing["stage"], string, string, string] =
    settled ? ["done", "Money received", "", `${hi} Your ${money} is in. Thank you, ${c.name}! 🧡 What's one thing we could make easier next time?`]
    // Only the rest is missing, so never ask for all of it again.
    : c.reportedCents && c.gotCents > 0 ? ["money", `Received ${dollars(c.gotCents)} of ${money}`, `Confirm that the remaining ${rest} was sent and received.`, `${hi} Thank you for raising ${money}! 🧡 We've received ${dollars(c.gotCents)} so far. Have you sent the remaining ${rest}? If so, could you share the date and the name on the payment?`]
    : c.reportedCents ? ["money", c.sent ? `Reports sending ${money}` : `Raised ${money}, not yet received`, c.sent ? `Confirm that the ${money} was received.` : `Confirm that the ${money} was sent and received.`, c.sent ? `${hi} Thank you for raising ${money} and sending it in! 🧡 So that we can match it to ${c.name}, could you share the date you sent it and the name on the payment?` : `${hi} Thank you for raising ${money}! 🧡 Have you had a chance to send it in? If so, could you share the date and the name on the payment?`]
    : c.date && c.date < day ? ["result", `Took place ${shortDate(c.date)}, no results yet`, "Ask how the fundraiser went and how much it raised.", `${hi} How did your fundraiser on ${longDate(c.date)} go? 🧡 We'd love to hear about how much you raised and whether you've sent it in yet.`]
    : c.date ? ["planned", `Planned for ${shortDate(c.date)}`, "Check that they have everything they need.", `${hi} Your fundraiser is ${longDate(c.date)}. Is everything ready? Let me know if there's anything I can help with.`]
    : ["date", "No date yet", "Confirm their plans and a date.", `${hi} Is your fundraiser still on? 🧡 ${idea ? `I have it down as "${idea}." ` : ""}What date works for you, and is there anything you need from me?`];
  // An old note has been overtaken, so say what's true now instead.
  const noted = !settled && !!c.note.text && !!c.note.on && daysBetween(c.note.on, day) <= LATE_AFTER;
  const back = c.contactedOn ? addDays(c.contactedOn, CHECK_BACK) : "", start = day > CLOSE_OUT_FROM ? day : CLOSE_OUT_FROM;
  return { ...c, idea, stage, line, message, settled, next: noted ? c.note.text : ask, on: settled ? "" : [noted ? c.note.on : back || start, back].sort().pop()!, late: !settled && !!c.date && daysBetween(c.date, day) >= LATE_AFTER };
}
/** Who to write to first: late ones, then by the day to ask. Settled ones last. */
export const byUrgency = (a: Closing, b: Closing) => Number(a.settled) - Number(b.settled) || Number(b.late) - Number(a.late) || a.on.localeCompare(b.on) || a.name.localeCompare(b.name);
