import "server-only";
import type { Prisma } from "@prisma/client";
import { createRecord, updateRecord } from "@/lib/airtable/client";
import { prisma } from "@/lib/prisma";
import { withLock } from "./db";
import { costsOf, moneyFor } from "./domain";
import { eventFields, pageFields, recordName, whatChanged } from "./event-record-rules";
import { addDays } from "./follow-up";
import { read, readFresh, str, type Row } from "./records";

/**
 * Airtable keeps one Fundraisers record for each shared event, so its results sit beside every other fundraiser. Bridge
 * writes the facts it knows, and only when they change. The summary, photos, permission, notes and other costs belong to people.
 */
const TABLE = "Fundraisers", PAGES = "Team Fundraisers";
/** Refunds can still change an event's total for a while after it's over. */
const SETTLES = 90;
const WITH_MONEY = { payments: { include: { lines: true } }, costs: true } satisfies Prisma.ClubFundraiserInclude;
const arrived = (db: Prisma.TransactionClient, fundraiserId: string) => db.clubGuest.count({ where: { arrivedAt: { not: null }, signup: { fundraiserId } } });
const rowFor = (rows: Row[], slug: string) => rows.find((r) => str(r.fields["Bridge Event"]) === slug);

type Was = { title: string; eventDate: string; projectIds: string[] };
/** Bring one event's record up to date, and its clubs' records with it. Safe to run twice. */
export async function saveEventRecord(eventId: string, was?: Was) {
  await withLock(`event-record:${eventId}`, async (tx) => {
    const e = await tx.sharedEvent.findUnique({ where: { id: eventId }, include: { fundraisers: { include: WITH_MONEY } } });
    if (!e || e.status === "draft") return;
    const clubs = await Promise.all(e.fundraisers.map(async (f) => ({ ...f, came: await arrived(tx, f.id) })));
    const row = rowFor(await readFresh(TABLE), e.slug), facts = eventFields(e, clubs, row?.fields, was);
    if (!row) { await createRecord(TABLE, { "Fundraiser Name": recordName(e), Type: "Event", "Bridge Event": e.slug, ...facts }); return; }
    const changed = whatChanged(row.fields, facts);
    if (Object.keys(changed).length) await updateRecord(TABLE, row.id, changed);
  });
  await savePageRecords({ sharedEventId: eventId });
}

/** What each club has collected online and how many people came, on its own Team Fundraisers record. */
async function savePageRecords(where: Prisma.ClubFundraiserWhereInput) {
  const pages = await prisma.clubFundraiser.findMany({ where: { ...where, airtableId: { not: null } }, include: WITH_MONEY });
  if (!pages.length) return;
  const rows = new Map((await readFresh(PAGES)).map((r) => [r.id, r]));
  for (const f of pages) {
    const row = rows.get(f.airtableId!); if (!row) continue;
    const changed = whatChanged(row.fields, pageFields(moneyFor(f.payments, costsOf(f)).collected, await arrived(prisma, f.id)));
    if (Object.keys(changed).length) await updateRecord(PAGES, row.id, changed);
  }
}

/** The same, for the moments when Airtable being down mustn't stop anyone. The daily run picks up whatever was missed. */
export const keepEventRecord = (eventId: string, was?: Was) => saveEventRecord(eventId, was).catch((e) => console.error("[events] Airtable record", eventId, e));

/** Once a day: every event that's open or recently over, and every club's own fundraiser. */
export async function saveEveryRecord(day: string) {
  const since = addDays(day, -SETTLES), events = await prisma.sharedEvent.findMany({ where: { OR: [{ status: "open" }, { status: { in: ["ended", "cancelled"] }, eventDate: { gte: since } }] }, select: { id: true } });
  let failed = 0;
  for (const e of events) await saveEventRecord(e.id).catch((error) => { failed++; console.error("[events] Airtable record", e.id, error); });
  await savePageRecords({ sharedEventId: null, OR: [{ status: "published" }, { endedAt: { gte: new Date(`${since}T00:00:00Z`) } }] }).catch((error) => { failed++; console.error("[events] club records", error); });
  return { events: events.length, failed };
}

/** Where to see an event or a club's part of it in Airtable. Null until it has a record. */
export async function eventRecordUrl(slug: string) {
  const row = await read(TABLE).then((rows) => rowFor(rows, slug)).catch(() => null);
  return row ? `https://airtable.com/${process.env.AIRTABLE_BASE_ID}/tblGgAVot8EiPcAm5/${row.id}` : null;
}
export const pageRecordUrl = (airtableId: string) => `https://airtable.com/${process.env.AIRTABLE_BASE_ID}/tblIXMl1ohhY7tnp6/${airtableId}`;
