"use server";
import { redirect } from "next/navigation";
import { attempt, field } from "@/lib/clubs/action";
import { requireStaff } from "@/lib/clubs/access";
import { isDate, isTime, parseDollars } from "@/lib/clubs/domain";
import { checkIn, closeEvent, openEvent, saveEvent } from "@/lib/clubs/events";
import type { FormState } from "@/lib/clubs/form";
import { ClubError } from "@/lib/clubs/registration";

// Every action checks for staff itself. A page being hidden isn't protection.

export async function save(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    const date = (name: string, what: string, required = false) => { const v = field(form, name, 10); if (v ? !isDate(v) : required) throw new ClubError(`Pick ${what}.`); return v; };
    const time = (name: string) => { const v = field(form, name, 5); if (v && !isTime(v)) throw new ClubError("Check your times."); return v || null; };
    const money = (name: string, what: string) => { const v = parseDollars(field(form, name, 12)); if (v === null) throw new ClubError(`Check ${what}. Use a number, like 20.`); return v; };
    const count = (name: string, what: string) => { const v = field(form, name, 6); if (v && !/^\d+$/.test(v)) throw new ClubError(`Check ${what}. Use a whole number.`); return v ? Number(v) || null : null; };
    const need = (n: number | null, what: string) => { if (!n) throw new ClubError(`Add ${what}.`); return n; };
    const waiverUrl = field(form, "waiverUrl", 500) || null;
    if (waiverUrl && !(URL.canParse(waiverUrl) && new URL(waiverUrl).protocol === "https:")) throw new ClubError("The form's link has to start with https://.");
    const e = await saveEvent(id, {
      title: field(form, "title", 90), description: field(form, "description", 3000), buttonText: field(form, "buttonText", 60) || null, projectIds: form.getAll("projectIds").filter((p): p is string => typeof p === "string").slice(0, 20),
      eventDate: date("eventDate", "the day of the event", true), startTime: time("startTime"), endTime: time("endTime"), location: field(form, "location") || null, ticketName: field(form, "ticketName", 80), priceCents: money("price", "the ticket price"), costCents: money("cost", "what the venue charges"),
      capacity: count("capacity", "how many people fit"), ticketGoal: need(count("ticketGoal", "the tickets to aim for"), "how many tickets each club should aim for"), ticketsPerClub: need(count("ticketsPerClub", "the most a club can sell"), "the most tickets a club can sell"), minTickets: count("minTickets", "the fewest tickets you need"),
      joinBy: date("joinBy", "the last day to join", true), decideBy: date("decideBy", "the day you'll decide") || null, advisorBy: date("advisorBy", "the day advisor details are due", true), depositDue: date("depositDue", "the day the deposit is due") || null, waiverUrl, cancellation: field(form, "cancellation", 600),
    }, by);
    redirect(`/admin/clubs/events/${e.slug}`);
  });
}
export async function open(id: string): Promise<FormState> { return attempt(async () => { await requireStaff(); await openEvent(id); }); }
export async function close(id: string, to: "ended" | "cancelled"): Promise<FormState> { return attempt(async () => { await requireStaff(); await closeEvent(id, to === "ended" ? "ended" : "cancelled"); }); }
/** Check someone in at the door, or undo it. */
export async function arrive(eventId: string, lineId: string, here: boolean): Promise<FormState> { return attempt(async () => { await checkIn(eventId, lineId, here, await requireStaff()); }); }
