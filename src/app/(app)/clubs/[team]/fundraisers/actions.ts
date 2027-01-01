"use server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { attempt, field } from "@/lib/clubs/action";
import { requireClubAdvisor, requireClubEditor } from "@/lib/clubs/access";
import { log } from "@/lib/clubs/db";
import { addPerson, changeChaperone } from "@/lib/clubs/events";
import { isDate, isEditable, isTime, parseDollars, type Item } from "@/lib/clubs/domain";
import type { FormState } from "@/lib/clubs/form";
import { applyChange, type GuestChange } from "@/lib/clubs/guests";
import { advisorApprove, createFundraiser, finishOne, getFundraiser, publish, saveDraft, submit, withdraw } from "@/lib/clubs/fundraisers";
import { ClubError } from "@/lib/clubs/registration";
import { FUNDRAISER_COLORS } from "@omelora/sunrise";
import { editable } from "./load";

export async function start(teamId: string, projectId: string, ideaKey: string, date: string): Promise<FormState> {
  return attempt(async () => {
    const me = await requireClubEditor(teamId);
    const f = await createFundraiser({ teamId, teamName: me.club.name, projectId, ideaKey, date, email: me.email, actor: me.as === "staff" ? "staff" : "leader" });
    redirect(`/clubs/${teamId}/fundraisers/${f.id}/edit`);
  });
}

function readItems(form: FormData): Item[] {
  let rows: unknown;
  try { rows = JSON.parse(field(form, "items", 20_000) || "[]"); } catch { throw new ClubError("We couldn't read your items. Please refresh the page and try again."); }
  if (!Array.isArray(rows) || rows.length > 20) throw new ClubError("You can add up to 20 items.");
  return rows.map((row: Record<string, unknown>) => {
    const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const name = text(row.name, 80), price = text(row.price, 12), quantity = text(row.quantity, 6);
    const priceCents = price ? parseDollars(price) : 0;
    if (priceCents === null) throw new ClubError(`Check the price of ${name || "each item"}.`);
    if (quantity && !/^\d+$/.test(quantity)) throw new ClubError(`Check the quantity for ${name || "each item"}.`);
    return { name, description: text(row.description, 200), priceCents, quantity: quantity ? Number(quantity) : null };
  }).filter((i) => i.name || i.priceCents);
}

export async function save(teamId: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const { f } = await editable(teamId, id);
    const date = (name: string) => { const v = field(form, name, 10); if (v && !isDate(v)) throw new ClubError("Check your dates."); return v; };
    const time = (name: string) => { const v = field(form, name, 5); if (v && !isTime(v)) throw new ClubError("Check your times."); return v; };
    const goalCents = parseDollars(field(form, "goal", 12) || "0");
    if (goalCents === null) throw new ClubError("Enter your goal as a number, such as 300.");
    await saveDraft(f, {
      title: field(form, "title", 90), description: field(form, "description", 3000), buttonText: f.kind === "donation" ? "" : field(form, "buttonText", 60), eventDate: date("eventDate"), startTime: time("startTime"), endTime: time("endTime"),
      location: field(form, "location"), pickup: field(form, "pickup", 400), orderDeadline: date("orderDeadline"), contactName: field(form, "contactName", 120), contactEmail: field(form, "contactEmail").toLowerCase(),
      cancellation: field(form, "cancellation", 600), goalCents, items: f.kind === "donation" ? [] : readItems(form),
    });
    const accent = field(form, "accent", 10);
    if (accent in FUNDRAISER_COLORS) await prisma.clubFundraiser.update({ where: { id }, data: { accent } });
    if (field(form, "then", 10) === "preview") redirect(`/clubs/${teamId}/fundraisers/${id}`);
    return { ok: "Saved." };
  });
}

export async function saveCover(teamId: string, id: string, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const { f } = await editable(teamId, id);
    if (!isEditable(f.status)) throw new ClubError("This fundraiser is under review and can't be edited right now.");
    const file = form.get("cover");
    if (!(file instanceof File) || !file.size) throw new ClubError("Choose a photo first.");
    if (file.size > 900_000) throw new ClubError("That photo is too large. Please try another one.");
    const data = Buffer.from(await file.arrayBuffer());
    // Trust the bytes, not the name. The browser always sends JPEG.
    if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) throw new ClubError("That file type isn't supported.");
    await prisma.clubFundraiserCover.upsert({ where: { fundraiserId: id }, create: { fundraiserId: id, type: "image/jpeg", data }, update: { data } });
    await prisma.clubFundraiser.update({ where: { id }, data: { advisorOkAt: null, advisorOkBy: null } });
  });
}

export async function sendForReview(teamId: string, id: string): Promise<FormState> {
  return attempt(async () => { const { f, by } = await editable(teamId, id); await submit(f, by); });
}
export async function takeBack(teamId: string, id: string): Promise<FormState> {
  return attempt(async () => { const { f, by } = await editable(teamId, id); await withdraw(f, by); });
}
/** `seen` is when the version on the advisor's screen was sent, so they can't approve one they haven't read. */
export async function approveAsAdvisor(teamId: string, id: string, seen: string): Promise<FormState> {
  return attempt(async () => {
    const me = await requireClubAdvisor(teamId), f = await getFundraiser(id);
    if (!f || f.teamId !== teamId) throw new ClubError("This fundraiser is no longer available.");
    await advisorApprove(f, seen, me.email);
  });
}
export async function goLive(teamId: string, id: string): Promise<FormState> {
  return attempt(async () => { const { f, by } = await editable(teamId, id); await publish(f.id, by); if ((await getFundraiser(id))?.status === "published") redirect(`/clubs/${teamId}/fundraisers/${id}/share`); });
}
export async function close(teamId: string, id: string, to: "ended" | "cancelled"): Promise<FormState> {
  return attempt(async () => { const { f, by } = await editable(teamId, id); await finishOne(f, to === "ended" ? "ended" : "cancelled", by); });
}

/** Ask us to cover a cost. This only records it. No money moves from here. */
export async function requestCost(teamId: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const { me, f, by } = await editable(teamId, id);
    if (["ended", "cancelled"].includes(f.status) && !me.staff) throw new ClubError("This fundraiser has ended. Please email us about any outstanding costs.");
    const label = field(form, "label", 160), amountCents = parseDollars(field(form, "amount", 12));
    if (!label) throw new ClubError("Describe the expense.");
    if (!amountCents) throw new ClubError("Enter the amount.");
    await prisma.clubCost.create({ data: { fundraiserId: id, label, amountCents, note: field(form, "note", 600) || null, createdBy: me.email } });
    await log({ kind: "cost_added", actor: by, teamId, projectId: f.projectId, fundraiserId: id });
    return { ok: "We've received your request and will email you before anything is booked or paid." };
  });
}

/** The advisor, or whoever leads the group, for a shared event. */
export async function savePerson(teamId: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => { await editable(teamId, id); await addPerson(teamId, id, { name: field(form, "personName", 120), email: field(form, "personEmail"), phone: field(form, "personPhone", 40) }); });
}
/** A club that hadn't asked its school has now, so staff can see it moving. */
export async function askedSchool(teamId: string, id: string): Promise<FormState> {
  return attempt(async () => { await editable(teamId, id); await prisma.clubProfile.updateMany({ where: { teamId, schoolPermission: "not-asked" }, data: { schoolPermission: "asking" } }); });
}
/** The school is okay with online payments. High schools hear that from their advisor instead. */
export async function schoolSaidYes(teamId: string, id: string): Promise<FormState> {
  return attempt(async () => { await editable(teamId, id); await prisma.clubProfile.update({ where: { teamId }, data: { schoolPermission: "yes" } }); });
}
export async function newChaperone(teamId: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => { await editable(teamId, id); await changeChaperone(teamId, id, { chaperoneName: field(form, "chaperoneName", 120), chaperonePhone: field(form, "chaperonePhone", 40) }); return { ok: "Saved." }; });
}

/** Check one line of an order off, or back on. */
export async function handOut(teamId: string, id: string, lineId: string, done: boolean): Promise<FormState> {
  return attempt(async () => {
    const { me } = await editable(teamId, id);
    await prisma.clubOrderLine.updateMany({ where: { id: lineId, payment: { fundraiserId: id } }, data: done ? { fulfilledAt: new Date(), fulfilledBy: me.email } : { fulfilledAt: null, fulfilledBy: null } });
  });
}

/** A change to who's coming with this club to a shared event. */
export async function guest(teamId: string, id: string, change: GuestChange): Promise<FormState> {
  return attempt(async () => { const { me, f } = await editable(teamId, id); await applyChange({ fundraiserId: f.id }, change, me.email); });
}
