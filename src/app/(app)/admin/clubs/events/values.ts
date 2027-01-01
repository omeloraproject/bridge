import type { SharedEvent } from "@prisma/client";
import { ideaByKey } from "@/lib/clubs/catalog";
import { startingDates } from "@/lib/clubs/event-rules";
import type { EventValues } from "./EventForm";

const money = (cents: number) => (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100)), text = (v: string | number | null) => String(v ?? "");

/** The January 30, 2027 Ice Skating Fundraiser, filled in, so only the place and time are left. Ten clubs selling 20 tickets each reach 200. After that day a new event starts without a date. */
export function startingValues(today: string): EventValues {
  const { starter } = ideaByKey("ice-skating")!, price = 2000, cost = 1000, eventDate = today < "2027-01-30" ? "2027-01-30" : "", dates = eventDate ? startingDates(eventDate) : { joinBy: "", advisorBy: "", depositDue: "" };
  return {
    title: starter.title, description: `${starter.description} Clubs from several schools will be there, so bring your friends.`, buttonText: starter.button ?? "", projectIds: [], eventDate, startTime: "", endTime: "", location: "", ticketName: starter.items[0].name,
    price: money(price), cost: money(cost), capacity: "", ticketGoal: "20", ticketsPerClub: "25", ticketTarget: "200", minTickets: "", joinBy: dates.joinBy, advisorBy: dates.advisorBy, decideBy: "", depositDue: dates.depositDue, waiverUrl: "", waiverGroup: "", cancellation: starter.cancellation ?? "",
  };
}
export const valuesOf = (e: SharedEvent): EventValues => ({
  title: e.title, description: e.description, buttonText: text(e.buttonText), projectIds: e.projectIds, eventDate: e.eventDate, startTime: text(e.startTime), endTime: text(e.endTime), location: text(e.location), ticketName: e.ticketName,
  price: money(e.priceCents), cost: money(e.costCents), capacity: text(e.capacity), ticketGoal: text(e.ticketGoal), ticketsPerClub: text(e.ticketsPerClub), ticketTarget: text(e.ticketTarget), minTickets: text(e.minTickets), joinBy: e.joinBy, advisorBy: e.advisorBy, decideBy: text(e.decideBy), depositDue: text(e.depositDue), waiverUrl: text(e.waiverUrl), waiverGroup: text(e.waiverGroup), cancellation: e.cancellation,
});
