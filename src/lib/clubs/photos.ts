import "server-only";
import { createHash } from "node:crypto";
import { getRecord, listRecordsByIds, updateRecord, uploadAttachment } from "@/lib/airtable/client";
import { prisma } from "@/lib/prisma";
import { keepEventRecord } from "./event-record";
import { log } from "./db";
import { addDays } from "./follow-up";
import { canSendPhotos, isJpeg, MAX_FEEDBACK, MAX_PHOTO_BYTES, MAX_PHOTOS } from "./photo-rules";
import { str, today, type Fields } from "./records";
import { ClubError } from "./registration";

/** What a club sends us after its event. It's all kept on the club's Team Fundraisers record in Airtable. */
const TABLE = "Team Fundraisers", SENT = "photos_sent", ANSWERED = "feedback_sent";
type Attachment = { id: string; filename?: string; url?: string; thumbnails?: { large?: { url: string } } };
type Page = { id: string; teamId: string; projectId: string; status: string; eventDate: string | null; slug: string | null; airtableId: string | null; sharedEventId: string | null };

function recordOf(f: Page) {
  if (!canSendPhotos(f, today())) throw new ClubError("You can send photos once your event has taken place.");
  if (!f.airtableId) throw new ClubError("We couldn't find this fundraiser's record. Please email us and we'll be happy to help.");
  return f.airtableId;
}
const filesOn = (fields?: Fields) => (Array.isArray(fields?.Photos) ? (fields.Photos as Attachment[]) : []);

const smallCopy = (x: Attachment) => x.thumbnails?.large?.url ?? x.url ?? "";

/** What the club has sent so far, straight from Airtable. */
export async function sentSoFar(f: Page) {
  const row = f.airtableId ? await getRecord<Fields>(TABLE, f.airtableId) : null;
  const files = filesOn(row?.fields);
  return { photos: files.length, files: files.map((x) => ({ id: x.id, src: smallCopy(x) })), feedback: str(row?.fields["What They'd Change"]) };
}
/** Which of these fundraisers have sent photos, and which have answered our question. They're kept apart, so a comment never passes for photos. */
export async function whoSent(ids: string[]) {
  const all = await prisma.clubEvent.findMany({ where: { kind: { in: [SENT, ANSWERED] }, fundraiserId: { in: ids } }, select: { kind: true, fundraiserId: true } });
  const of = (kind: string) => new Set(all.filter((e) => e.kind === kind).map((e) => e.fundraiserId));
  return { photos: of(SENT), feedback: of(ANSWERED) };
}
export type Sent = { count: number; /** Small copies. Airtable's links stop working after a few hours, so they're never kept. */ previews: { small: string; full: string }[]; /** It answered our question. */ answered: boolean; feedback: string };
/** What each of these Team Fundraisers records has now, by record. Null when Airtable isn't answering. */
export async function whatTheySent(records: string[]): Promise<Map<string, Sent> | null> {
  const rows = await listRecordsByIds<Fields>(TABLE, records).catch((e) => { console.error("[clubs] photos", e); return null; });
  return rows && new Map(rows.map((r) => { const files = filesOn(r.fields), feedback = str(r.fields["What They'd Change"]); return [r.id, { count: files.length, previews: files.filter((x) => x.url).map((x) => ({ small: smallCopy(x), full: x.url! })), answered: !!feedback, feedback }]; }));
}

/** How long a club's missing photos stay on To do. After that, asking again rarely helps. */
const STILL_ASKING = 14;
/** Recent events with clubs that haven't sent a photo, for To do. It counts the same way as the event's own page. */
export async function photosOwed(day: string) {
  const events = await prisma.sharedEvent.findMany({ where: { status: { in: ["open", "ended"] }, eventDate: { lt: day, gte: addDays(day, -STILL_ASKING) } }, orderBy: { eventDate: "asc" }, include: { fundraisers: { where: { status: { in: ["published", "ended"] }, airtableId: { not: null } }, select: { id: true, airtableId: true } } } });
  const clubs = events.flatMap((e) => e.fundraisers); if (!clubs.length) return [];
  const [files, logged] = await Promise.all([whatTheySent(clubs.map((f) => f.airtableId!)), whoSent(clubs.map((f) => f.id))]);
  return events.map((e) => ({ slug: e.slug, title: e.title, clubs: e.fundraisers.filter((f) => { const s = files?.get(f.airtableId!); return s ? !s.count : !logged.photos.has(f.id); }).length })).filter((e) => e.clubs);
}

/** Save one photo. Sending the same one again, after a lost connection, doesn't add it twice. */
export async function savePhoto(f: Page, bytes: Buffer) {
  const id = recordOf(f);
  if (bytes.length > MAX_PHOTO_BYTES) throw new ClubError("That photo is too large. Please try another one.");
  if (!isJpeg(bytes)) throw new ClubError("That file type isn't supported. Please choose a JPG or PNG.");
  const name = `${f.slug ?? "event"}-${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}.jpg`, files = filesOn((await getRecord<Fields>(TABLE, id))?.fields);
  if (files.some((x) => x.filename === name)) return;
  if (files.length >= MAX_PHOTOS) throw new ClubError(`You can send up to ${MAX_PHOTOS} photos.`);
  // Recorded first, so a photo is never in Airtable without the answer that came with it.
  await updateRecord(TABLE, id, { "Photo Sharing Consent": true });
  await uploadAttachment(TABLE, id, "Photos", { name, type: "image/jpeg", bytes });
}

/** Take back one photo the club already sent. The others stay as they are. */
export async function takeBack(f: Page, photoId: string) {
  const id = recordOf(f), files = filesOn((await getRecord<Fields>(TABLE, id))?.fields), rest = files.filter((x) => x.id !== photoId);
  if (rest.length === files.length) return;
  // Permission was given for the photos, so it goes with the last one.
  await updateRecord(TABLE, id, { Photos: rest.map((x) => ({ id: x.id })), ...(rest.length ? {} : { "Photo Sharing Consent": false }) });
  // With none left, the club hasn't sent photos, and we can ask again.
  if (!rest.length) await prisma.clubEvent.deleteMany({ where: { kind: SENT, fundraiserId: f.id } });
}

/** Save the rest once the photos are in, and remember that the club has answered. An empty answer never erases an earlier one. */
export async function finishSending(f: Page, feedback: string, actor: "leader" | "staff") {
  const id = recordOf(f), text = feedback.trim().slice(0, MAX_FEEDBACK), row = await getRecord<Fields>(TABLE, id), photos = filesOn(row?.fields).length;
  if (!text && !photos) throw new ClubError("Add a photo or tell us one thing you would change.");
  await updateRecord(TABLE, id, { ...(text ? { "What They'd Change": text } : {}), "Results Sent": str(row?.fields["Results Sent"]) || today() });
  const before = await whoSent([f.id]), note = (kind: typeof SENT | typeof ANSWERED) => log({ kind, actor, teamId: f.teamId, projectId: f.projectId, fundraiserId: f.id });
  if (photos && !before.photos.size) await note(SENT);
  if (text && !before.feedback.size) await note(ANSWERED);
  // Everyone checked in at the door, so the club doesn't have to count.
  if (f.sharedEventId) await keepEventRecord(f.sharedEventId);
}
