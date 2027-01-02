import "server-only";
import type { Prisma } from "@prisma/client";
import { createRecord, invalidateTable, updateRecord } from "@/lib/airtable/client";
import { prisma } from "@/lib/prisma";
import { withLock } from "./db";
import { moneyFor } from "./domain";
import { eventRecords, isBehind, twinOf, whatChanged, type Fields } from "./event-record-rules";
import { addDays } from "./follow-up";
import { keptOnline } from "./project-money";
import { num, read, readFresh, str, today, type Row } from "./records";
import { ClubError } from "./registration";

/**
 * Airtable keeps one Fundraisers record for each shared event, so its results sit beside every other fundraiser. Bridge
 * writes the facts it knows, and only when they change. The summary, photos, permission, notes, other money and other costs belong to people.
 */
const TABLE = "Fundraisers", PAGES = "Team Fundraisers";
/** Refunds can still change an event's total long after it's over. */
const SETTLES = 400;
const WITH_MONEY = { payments: { include: { lines: true } }, costs: true } satisfies Prisma.ClubFundraiserInclude;
const rowFor = (rows: Row[], slug: string) => rows.find((r) => str(r.fields["Bridge Event"]) === slug);
async function savePage(row: Row | undefined, next: Fields) {
  const changed = row ? whatChanged(row.fields, next) : {};
  if (row && Object.keys(changed).length) await updateRecord(PAGES, row.id, changed);
}

/** Bring one event's record up to date, and its clubs' records with it. Safe to run twice. */
export async function saveEventRecord(eventId: string) {
  await withLock(`event-record:${eventId}`, async (tx) => {
    const e = await tx.sharedEvent.findUnique({ where: { id: eventId }, include: { fundraisers: { include: WITH_MONEY } } });
    if (!e || e.status === "draft") return;
    const clubs = []; for (const f of e.fundraisers) clubs.push({ ...f, came: await tx.clubGuest.count({ where: { arrivedAt: { not: null }, signup: { fundraiserId: f.id } } }) });
    const [rows, pageRows] = await Promise.all([readFresh(TABLE), clubs.some((c) => c.airtableId) ? readFresh(PAGES) : []]), row = rowFor(rows, e.slug), pagesById = new Map(pageRows.map((r) => [r.id, r]));
    const next = eventRecords(e, clubs, row?.fields, new Map(pageRows.map((r) => [r.id, r.fields])), today());
    // The clubs first. The event's record remembers what was written, so it's saved once that's true.
    for (const [id, fields] of next.pages) await savePage(pagesById.get(id), fields);
    if (!row) { await createRecord(TABLE, { Type: "Event", "Bridge Event": e.slug, ...next.event }); return; }
    const changed = whatChanged(row.fields, next.event);
    if (Object.keys(changed).length) await updateRecord(TABLE, row.id, changed);
  });
}

/** The same, for the moments when Airtable being down mustn't stop anyone. The daily run picks up whatever was missed. */
export const keepEventRecord = (eventId: string) => saveEventRecord(eventId).catch((e) => console.error("[events] Airtable record", eventId, e));

/** Staff pressing the button on the event's page. They need to know if it didn't work. */
export async function retryEventRecord(eventId: string) {
  await saveEventRecord(eventId).catch((e) => { console.error("[events] Airtable record", eventId, e); throw new ClubError("Airtable isn't responding right now. Everything is saved in Bridge, so please try again in a few minutes."); });
  // The page's copy can be a minute old, even when there was nothing left to write.
  invalidateTable(TABLE);
}

/** What clubs running their own fundraiser have collected online, and what that leaves. */
async function saveSoloPages(since: string) {
  const pages = await prisma.clubFundraiser.findMany({ where: { sharedEventId: null, airtableId: { not: null }, OR: [{ status: "published" }, { endedAt: { gte: new Date(`${since}T00:00:00Z`) } }] }, include: WITH_MONEY });
  if (!pages.length) return;
  const rows = new Map((await readFresh(PAGES)).map((r) => [r.id, r]));
  for (const f of pages) await savePage(rows.get(f.airtableId!), { "Collected Online": f.status === "cancelled" ? 0 : moneyFor(f.payments).collected / 100, "Kept Online": keptOnline([f])[0] / 100 });
}

/** Once a day: every event that's open or has ended in the past year, and every club's own fundraiser. */
export async function saveEveryRecord(day: string) {
  const since = addDays(day, -SETTLES), events = await prisma.sharedEvent.findMany({ where: { OR: [{ status: "open" }, { status: { in: ["ended", "cancelled"] }, eventDate: { gte: since } }] }, select: { id: true } });
  let failed = 0;
  for (const e of events) await saveEventRecord(e.id).catch((error) => { failed++; console.error("[events] Airtable record", e.id, error); });
  await saveSoloPages(since).catch((error) => { failed++; console.error("[events] club records", error); });
  return { events: events.length, failed };
}

/** The event's Airtable record as staff see it, and one made by hand that may be the same event. `reached` is false when Airtable isn't answering. */
export async function eventInAirtable(e: { title: string; slug: string; status: string; eventDate: string; location: string | null; projectIds: string[] }, clubs: { teamId: string; airtableId: string | null }[], collectedCents: number) {
  const rows = await read(TABLE).catch((error) => { console.error("[events] reading Airtable", error); return null; }), own = rows && rowFor(rows, e.slug), twin = rows && e.status !== "cancelled" ? twinOf(rows, e, clubs.map((c) => c.teamId)) : null;
  const url = (id: string) => `https://airtable.com/${process.env.AIRTABLE_BASE_ID}/tblGgAVot8EiPcAm5/${id}`, cents = (name: string) => Math.round(num(own?.fields[name]) * 100);
  return { reached: !!rows, own: own ? { url: url(own.id), otherMoney: cents("Other Money"), otherCosts: cents("Other Costs"), received: own.fields["Money Status"] === "Received", behind: isBehind(e, clubs.filter((c) => c.airtableId).map((c) => c.teamId), collectedCents, own.fields) } : null, twin: twin ? { name: str(twin.row.fields["Fundraiser Name"]) || "Untitled", url: url(twin.row.id), likely: twin.likely } : null };
}
/** Where to see a club's part of it. */
export const pageRecordUrl = (airtableId: string) => `https://airtable.com/${process.env.AIRTABLE_BASE_ID}/tblIXMl1ohhY7tnp6/${airtableId}`;
