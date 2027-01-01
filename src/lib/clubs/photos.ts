import "server-only";
import { createHash } from "node:crypto";
import { getRecord, updateRecord, uploadAttachment } from "@/lib/airtable/client";
import { prisma } from "@/lib/prisma";
import { log } from "./db";
import { canSendPhotos, isJpeg, MAX_FEEDBACK, MAX_PHOTO_BYTES, MAX_PHOTOS } from "./photo-rules";
import { str, today, type Fields } from "./records";
import { ClubError } from "./registration";

/** What a club sends us after its event. It's all kept on the club's Team Fundraisers record in Airtable. */
const TABLE = "Team Fundraisers", SENT = "photos_sent";
type Page = { id: string; teamId: string; projectId: string; status: string; eventDate: string | null; slug: string | null; airtableId: string | null };

function recordOf(f: Page) {
  if (!canSendPhotos(f, today())) throw new ClubError("You can send photos once your event has taken place.");
  if (!f.airtableId) throw new ClubError("We couldn't find this fundraiser's record. Please email us and we'll be happy to help.");
  return f.airtableId;
}
const filesOn = (fields?: Fields) => (Array.isArray(fields?.Photos) ? (fields.Photos as { filename?: string }[]) : []);

/** What the club has sent so far, straight from Airtable. */
export async function sentSoFar(f: Page) {
  const row = f.airtableId ? await getRecord<Fields>(TABLE, f.airtableId) : null;
  return { photos: filesOn(row?.fields).length, feedback: str(row?.fields["What They'd Change"]) };
}
/** Which of these fundraisers have sent us something. */
export const whoSent = async (ids: string[]) => new Set((await prisma.clubEvent.findMany({ where: { kind: SENT, fundraiserId: { in: ids } }, select: { fundraiserId: true } })).map((e) => e.fundraiserId));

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

/** Save the rest once the photos are in, and remember that the club has answered. An empty answer never erases an earlier one. */
export async function finishSending(f: Page, feedback: string, actor: "leader" | "staff") {
  const id = recordOf(f), text = feedback.trim().slice(0, MAX_FEEDBACK), row = await getRecord<Fields>(TABLE, id);
  if (!text && !filesOn(row?.fields).length) throw new ClubError("Add a photo or tell us one thing you would change.");
  // Everyone checked in at the door, so the club doesn't have to count.
  const came = await prisma.clubGuest.count({ where: { arrivedAt: { not: null }, signup: { fundraiserId: f.id } } });
  await updateRecord(TABLE, id, { ...(text ? { "What They'd Change": text } : {}), ...(came ? { "People Who Came": came } : {}), "Results Sent": str(row?.fields["Results Sent"]) || today() });
  if (!(await whoSent([f.id])).size) await log({ kind: SENT, actor, teamId: f.teamId, projectId: f.projectId, fundraiserId: f.id });
}
