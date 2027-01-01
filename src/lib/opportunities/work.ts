import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Prisma, Work } from "@prisma/client";
import { auth } from "@/auth";
import { getPersonActivities } from "@/lib/activitiesCache";
import { asStringArray, getRecord, listAllRecords, reserveRecord, updateRecord, uploadAttachment } from "@/lib/airtable/client";
import { createWorkHours } from "@/lib/airtable/hours-work";
import type { HoursFields } from "@/lib/airtable/hours";
import type { ClaimedActivity } from "@/lib/airtable";
import { withLock } from "@/lib/clubs/db";
import { ClubError } from "@/lib/clubs/registration";
import { readFingerprints } from "@/lib/evidenceFingerprints";
import { refreshHoursCache } from "@/lib/hoursCache";
import { prisma } from "@/lib/prisma";
import { BRIDGE_URL } from "@/lib/urls";
import { opportunityFor, type Opportunity } from "./catalog";
import { compareDays, emptyDraft, filesIn, hoursOf, material, normalize, problemsIn, str, titleOf, type Data, type Problem, type Workflow } from "./schema";
import { canEdit, collectionFor } from "./status";
import { workflow } from "./workflows";

/** Something the person can fix. The message is shown as is. */
export class WorkError extends ClubError {
  constructor(message: string, readonly status = 409, readonly problems: Problem[] = []) { super(message); }
}
type Db = Prisma.TransactionClient;
export type Me = { id: string; name: string };
export const json = (v: unknown) => v as Prisma.InputJsonValue;
export const dataOf = (v: Prisma.JsonValue): Data => (v && typeof v === "object" && !Array.isArray(v) ? (v as Data) : {});
export const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");
export const workflowOf = (w: { workflow: string }): Workflow => { const found = workflow(w.workflow); if (!found) throw new Error(`Unknown workflow ${w.workflow}`); return found; };
/** One of someone's own changes waits for the other, in two tabs or two devices. */
const mine = (personId: string) => `work:${personId}`;

export async function me(): Promise<Me | null> {
  const user = (await auth())?.user;
  return user?.personId ? { id: user.personId, name: user.name?.trim() || "Volunteer" } : null;
}
export const event = (db: Db, e: { workId: string; kind: string; actor: { id: string | null; name: string }; version?: number; note?: string | null; internal?: boolean; data?: unknown }) =>
  db.workEvent.create({ data: { workId: e.workId, kind: e.kind, version: e.version, actorId: e.actor.id, actorName: e.actor.name, note: e.note || null, internal: e.internal ?? false, ...(e.data === undefined ? {} : { data: json(e.data) }) } });

/** Someone's sign-up for an ongoing role, or null for anything else, including another person's. */
export async function roleFor(personId: string, claimId: string): Promise<{ claim: ClaimedActivity; opportunity: Opportunity; workflow: Workflow } | null> {
  const claim = (await getPersonActivities(personId)).find((c) => c.id === claimId && c.status !== "Cancelled");
  const opportunity = opportunityFor(claim?.activityId), w = opportunity && workflow(opportunity.workflow);
  return claim?.activity && opportunity && w ? { claim, opportunity, workflow: w } : null;
}
/** Starting something new needs the role to be open. Finishing what you started doesn't. */
export const acceptsNew = (claim: ClaimedActivity) => ["active", "open", "full"].includes(claim.activity?.status?.trim().toLowerCase() ?? "");

// ── Assignments ──

const WEEK = 7 * 24 * 3600_000;
/** Who holds a topic: anyone whose work was sent in, and drafts touched in the last week. An idle draft frees its topic. */
const holding = (): Prisma.WorkWhereInput => ({ OR: [{ status: { in: ["submitted", "in_review", "changes", "approved"] } }, { status: "draft", updatedAt: { gt: new Date(Date.now() - WEEK) } }] });
export async function topicsFor(activityId: string, db: Db = prisma) {
  const topics = await db.workTopic.findMany({ where: { activityId, open: true }, orderBy: { code: "asc" }, include: { _count: { select: { works: { where: holding() } } } } });
  return topics.map((t) => ({ id: t.id, code: t.code, title: t.title, detail: t.detail, left: Math.max(0, t.capacity - t._count.works) }));
}

const DRAFTS = 5;
export async function startWork(person: Me, claimId: string, topicId: string | null): Promise<string> {
  const role = await roleFor(person.id, claimId);
  if (!role) throw new WorkError("We couldn't find this activity in your account.", 404);
  if (!acceptsNew(role.claim)) throw new WorkError("This opportunity isn't taking new assignments right now. You can still finish anything you've already started.");
  const { opportunity: o, workflow: w } = role;
  return withLock(mine(person.id), async (tx) => {
    const open = await tx.work.findMany({ where: { personId: person.id, activityId: o.activityId, status: "draft" }, orderBy: { updatedAt: "desc" } });
    // A second click, or an untouched draft, opens what's already there.
    const same = open.find((x) => x.topicId === topicId && x.saves === 0);
    if (same) return same.id;
    if (open.length >= DRAFTS) throw new WorkError(`You already have ${DRAFTS} drafts for this opportunity. Please submit or delete one before starting another.`);
    let preset: Data = {};
    if (topicId) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`topic:${topicId}`}))`;
      const topic = await tx.workTopic.findFirst({ where: { id: topicId, activityId: o.activityId, open: true }, include: { _count: { select: { works: { where: holding() } } } } });
      if (!topic || topic._count.works >= topic.capacity) throw new WorkError("Someone just took that assignment. Please choose another one or bring your own idea.");
      preset = dataOf(topic.preset);
    }
    const made = await tx.work.create({ data: { personId: person.id, personName: person.name, claimId, activityId: o.activityId, workflow: w.id, topicId, data: json(emptyDraft(w, preset)) } });
    await event(tx, { workId: made.id, kind: "started", actor: person });
    return made.id;
  });
}

/** Someone's own work. Anyone else's looks like it doesn't exist. */
async function own(db: Db, personId: string, workId: string): Promise<Work> {
  const work = await db.work.findFirst({ where: { id: workId, personId } });
  if (!work) throw new WorkError("We couldn't find this assignment.", 404);
  return work;
}
function editable(work: Work) {
  if (!canEdit(work.status)) throw new WorkError(work.status === "approved" ? "This work has been approved. Reopen it if you need to change something." : "This work is being reviewed, so it can't be changed right now.");
}

export async function saveDraft(personId: string, workId: string, data: unknown, saves: number): Promise<{ saves: number }> {
  return withLock(mine(personId), async (tx) => {
    const work = await own(tx, personId, workId), w = workflowOf(work);
    editable(work);
    if (saves !== work.saves) throw new WorkError("A newer version of this draft was saved in another tab or on another device. Reload the page to continue from it.", 412);
    const clean = normalize(w, data);
    const saved = await tx.work.update({ where: { id: work.id }, data: { data: json(clean), title: titleOf(w, clean).slice(0, 200), saves: { increment: 1 } } });
    return { saves: saved.saves };
  });
}

export async function deleteDraft(personId: string, workId: string) {
  await withLock(mine(personId), async (tx) => {
    const work = await own(tx, personId, workId);
    if (work.status !== "draft" || work.version > 0) throw new WorkError("Work you've already submitted stays on your record, so it can't be deleted.");
    await tx.work.delete({ where: { id: work.id } });
  });
}

/** Changing approved work takes its approval away until someone reviews it again. What was already published stays on record. */
export async function reopenWork(person: Me, workId: string) {
  await withLock(mine(person.id), async (tx) => {
    const work = await own(tx, person.id, workId);
    if (work.status !== "approved" || workflowOf(work).kind !== "resource") throw new WorkError("This work can't be reopened.");
    await tx.work.update({ where: { id: work.id }, data: { status: "changes", approvedVersion: null, decidedAt: null } });
    await event(tx, { workId: work.id, kind: "reopened", actor: person, version: work.version });
  });
}

// ── Files ──

/** Vercel stops larger uploads before they reach us. */
export const MAX_FILE = 4 * 1024 * 1024, MAX_FILES = 60;
/** What the file really is, whatever its name says. */
export function fileType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 1024).includes("%PDF-")) return "application/pdf";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}
const ACCEPTS = { pdf: ["application/pdf"], image: ["image/png", "image/jpeg"], proof: ["application/pdf", "image/png", "image/jpeg"] };
export async function addFile(personId: string, workId: string, accept: keyof typeof ACCEPTS, name: string, bytes: Buffer) {
  if (!bytes.length) throw new WorkError("That file is empty.", 422);
  if (bytes.length > MAX_FILE) throw new WorkError("That file is over 4 MB. Please make it smaller and try again.", 413);
  const type = fileType(bytes);
  if (!type || !ACCEPTS[accept].includes(type)) throw new WorkError(accept === "pdf" ? "Please choose a PDF." : accept === "image" ? "Please choose a PNG or JPEG image." : "Please choose a PDF, PNG or JPEG.", 422);
  return withLock(mine(personId), async (tx) => {
    const work = await own(tx, personId, workId);
    editable(work);
    const before = await tx.workFile.findMany({ where: { workId }, select: { id: true, name: true, type: true, size: true, sha256: true } }), hash = sha256(bytes), again = before.find((f) => f.sha256 === hash);
    if (again) return { id: again.id, name: again.name, type: again.type, size: again.size };
    if (before.length >= MAX_FILES) throw new WorkError("This assignment already has as many files as it can hold.");
    const safe = name.replace(/[^\p{L}\p{N} ._()-]+/gu, "").trim().slice(-120) || "file";
    return tx.workFile.create({ data: { workId, name: safe, type, size: bytes.length, sha256: hash, data: bytes }, select: { id: true, name: true, type: true, size: true } });
  });
}

// ── Sending it in ──

/** The same report, or the same days, sent in twice. Real new sessions always get through. */
async function checkService(tx: Db, work: Work, data: Data, hashes: string[]) {
  const others = await tx.work.findMany({ where: { personId: work.personId, activityId: work.activityId, id: { not: work.id }, status: { in: ["submitted", "in_review", "approved"] } }, select: { data: true } });
  const days = { start: str(data.start), end: str(data.end) };
  for (const other of others.map((x) => dataOf(x.data))) {
    const meet = compareDays(days, { start: str(other.start), end: str(other.end) });
    if (meet === "overlap") throw new WorkError("You've already sent in hours for some of these days. Choose dates that don't overlap with your earlier record.", 422, [{ path: "start", message: `You've already recorded ${str(other.start)} to ${str(other.end)}.` }]);
    if (meet === "shared" && data.sameDay !== true) throw new WorkError("One of these days is already on an earlier record. If these are different sessions, check the box below your report.", 422, [{ path: "sameDay", message: "Please confirm that these are different sessions." }]);
  }
  if (!hashes.length) return;
  // Reports sent in before this page existed are on the Hours record itself.
  const older = await listAllRecords<HoursFields>("Hours", { filterByFormula: "AND({Evidence Fingerprints}!='',OR({Status}='Approved',{Status}='Submitted'))" });
  if (older.some((r) => asStringArray(r.fields["Linked Person"]).includes(work.personId) && !r.fields["Work Reference"]?.startsWith(`BridgeWork:${work.id}:`) && readFingerprints(r.fields["Evidence Fingerprints"]).some((h) => hashes.includes(h))))
    throw new WorkError("You've already sent in this report. Please request a new one that covers your new sessions.", 422, [{ path: "report", message: "This report is already on an earlier record." }]);
}

export async function submitWork(person: Me, workId: string, raw: unknown, saves: number): Promise<{ late: boolean }> {
  await withLock(mine(person.id), async (tx) => {
    const work = await own(tx, person.id, workId), w = workflowOf(work);
    editable(work);
    if (saves !== work.saves) throw new WorkError("A newer version of this draft was saved in another tab or on another device. Reload the page to continue from it.", 412);
    const data = normalize(w, raw), problems = problemsIn(w, data);
    const files = await tx.workFile.findMany({ where: { workId }, select: { id: true, sha256: true } }), known = new Map(files.map((f) => [f.id, f.sha256])), used = filesIn(w, data);
    if (used.some((f) => !known.has(f.id))) throw new WorkError("One of your files didn't finish uploading. Please add it again.", 422);
    if (problems.length) throw new WorkError(problems.length === 1 ? "One answer still needs your attention." : `${problems.length} answers still need your attention.`, 422, problems);

    const proofs = used.filter((f) => f.field.unique).map((f) => known.get(f.id)!);
    if (w.kind === "service") await checkService(tx, work, data, proofs);
    const text = material(w, data), hash = w.kind === "resource" && text.length > 80 ? sha256(text) : null;
    // Only files in work that was sent in count. A file in someone's unfinished draft isn't a copy of anything yet.
    const copies = proofs.length ? await tx.workFile.findMany({ where: { sha256: { in: proofs }, workId: { not: workId }, work: { version: { gt: 0 }, status: { not: "rejected" } } }, select: { workId: true, work: { select: { personId: true } } } }) : [];
    const twins = [...copies.map((c) => ({ id: c.workId, personId: c.work.personId })), ...(hash ? await tx.work.findMany({ where: { materialHash: hash, id: { not: workId }, version: { gt: 0 }, status: { not: "rejected" } }, select: { id: true, personId: true } }) : [])];
    if (twins.some((t) => t.personId === person.id)) throw new WorkError(w.kind === "service" ? "You've already sent in this report. Please request a new one that covers your new sessions." : `You've already sent in this ${w.noun}. If you're improving it, open your earlier submission instead.`, 422);

    const version = work.version + 1, changed = work.version > 0 && hash !== work.materialHash;
    await tx.workVersion.create({ data: { workId, version, title: titleOf(w, data).slice(0, 200), data: json(data) } });
    await tx.work.update({ where: { id: workId }, data: {
      data: json(data), title: titleOf(w, data).slice(0, 200), version, status: "submitted", approvedVersion: null, decidedAt: null, submittedAt: new Date(), materialHash: hash, saves: { increment: 1 },
      collection: work.collection ?? collectionFor(w.id, str(data.subject)), hoursAsked: hoursOf(w, data), personName: person.name,
      ...(w.publishes ? { share: str(data.share) || null, ageGroup: str(data.age) || null, credit: str(data.credit) || null,
        guardianToken: data.share === "yes" && data.age === "minor" ? work.guardianToken ?? randomBytes(24).toString("base64url") : null,
        // A parent agreed to the work they saw. Different words need a new yes.
        ...(changed || data.share !== "yes" || data.age !== "minor" ? { guardianName: null, guardianAt: null } : {}) } : {}),
    } });
    await event(tx, { workId, kind: "submitted", actor: person, version });
    // Someone else sent in the same thing. The reviewer should know, and it isn't for us to accuse anyone.
    if (twins.length) await event(tx, { workId, kind: "duplicate", actor: { id: null, name: "Bridge" }, version, internal: true, note: "Another volunteer has sent in the same file or the same text.", data: { works: [...new Set(twins.map((t) => t.id))] } });
    // Files that were replaced before anyone saw them.
    const versions = await tx.workVersion.findMany({ where: { workId }, select: { data: true } }), keep = new Set(versions.flatMap((v) => filesIn(w, dataOf(v.data)).map((f) => f.id)));
    await tx.workFile.deleteMany({ where: { workId, id: { notIn: [...keep] } } });
  });
  try { await recordHours(workId); return { late: false }; }
  catch (error) { console.error("[work] hours not recorded yet", workId, error); return { late: true }; }
}

/**
 * Makes the hours request for work that was sent in. One assignment asks for hours once: revising it doesn't ask again, unless
 * the first request was turned down. Safe to run again, so a failed step finishes on the next visit.
 */
export async function recordHours(workId: string): Promise<void> {
  const changed = await withLock(`work-hours:${workId}`, async (tx) => {
    const work = await tx.work.findUnique({ where: { id: workId } });
    if (!work?.version) return false;
    const w = workflowOf(work), o = opportunityFor(work.activityId), version = await tx.workVersion.findUniqueOrThrow({ where: { workId_version: { workId, version: work.version } } }), data = dataOf(version.data);
    if (!o) return false;
    if (work.hoursId) {
      const current = await getRecord<HoursFields>("Hours", work.hoursId);
      if (current && (current.fields.Status !== "Rejected" || work.version <= (work.hoursVersion ?? 0))) return false;
    }
    const activity = await getRecord<{ "Activity Name"?: string }>("Activities", work.activityId), reference = `BridgeWork:${workId}:v${work.version}`;
    let submissionId = work.submissionId;
    if (w.kind === "resource") {
      const row = await reserveRecord("Submissions", "Evidence Key", `BridgeWork:${workId}`);
      submissionId = row.id;
      await updateRecord("Submissions", row.id, { "Linked Person": [work.personId], "Linked Activity": [work.activityId], "Linked Claim": [work.claimId], Content: `${work.title}\n${BRIDGE_URL}/review-resources/${workId}`, "Submitted Date": new Date().toISOString().slice(0, 10), ...(row.fields.Status ? {} : { Status: "Submitted" }) });
    } else {
      const row = await reserveRecord("Hours", "Work Reference", reference), proof = (row.fields as HoursFields).Proof ?? [], wanted = filesIn(w, data).map((f) => f.id);
      const files = await tx.workFile.findMany({ where: { workId, id: { in: wanted } } });
      await updateRecord("Hours", row.id, { "Linked Person": [work.personId], "Linked Activity": [work.activityId], "Linked Claim": [work.claimId], "Credit Type": "Volunteer Work", "Evidence Fingerprints": files.map((f) => f.sha256).join("\n") });
      for (const f of files) {
        const name = `${f.id.slice(-6)}-${f.name}`;
        if (!proof.some((p) => p.filename === name)) await uploadAttachment("Hours", row.id, "Proof", { name, type: f.type, bytes: Buffer.from(f.data) });
      }
    }
    const sessions = Number(data.sessions) || 0;
    const hours = await createWorkHours({
      personId: work.personId, claim: { id: work.claimId, activityId: work.activityId, isLegacySignUp: false },
      activity: { id: work.activityId, name: activity?.fields["Activity Name"] ?? o.title, hoursValue: 0 }, reference,
      submissionIds: submissionId && w.kind === "resource" ? [submissionId] : [], requestedHours: hoursOf(w, data), quantity: w.kind === "service" && sessions ? sessions : 1, creditType: "Volunteer Work", ownershipAgreement: true,
      workType: w.kind === "service" ? "Service Evidence" : "Resource",
      notes: w.kind === "service" ? [`${o.organization}, ${str(data.subject)}, ${data.minutes} direct tutoring minutes${sessions ? ` in ${sessions} ${sessions === 1 ? "session" : "sessions"}` : ""}.`, str(data.notes)].filter(Boolean).join(" ") : `${o.title}: ${work.title}`,
      ...(w.kind === "service" ? { startedAt: str(data.start), completedDate: str(data.end) } : { startedAt: work.createdAt.toISOString() }),
    });
    await tx.work.update({ where: { id: workId }, data: { hoursId: hours.id, hoursVersion: work.version, submissionId } });
    return true;
  });
  if (changed) await refreshHoursCache().catch((e) => console.error("[work] hours cache", e));
}

/** An hours decision. For a service record that's the whole review. For a resource it changes nothing here, because publication is its own decision. */
export async function hoursDecided(hoursId: string, status: string, note: string | null, by: { id: string | null; name: string }) {
  const found = await prisma.work.findFirst({ where: { hoursId }, select: { id: true, personId: true } });
  if (!found || !["Approved", "Rejected"].includes(status)) return;
  await withLock(mine(found.personId), async (tx) => {
    const work = await tx.work.findUniqueOrThrow({ where: { id: found.id } });
    if (workflowOf(work).kind !== "service" || work.status !== "submitted" || work.hoursId !== hoursId) return;
    const approved = status === "Approved";
    await tx.work.update({ where: { id: work.id }, data: { status: approved ? "approved" : "changes", approvedVersion: approved ? work.version : null, decidedAt: new Date() } });
    await event(tx, { workId: work.id, kind: approved ? "approved" : "changes", actor: by, version: work.version, note: note || (approved ? null : "Please check your report and the details you entered, then submit again.") });
  });
}

/** Finishes anything a failed step left behind, and picks up decisions made in Airtable itself. Never stops a page from loading. */
export async function catchUp(works: Pick<Work, "id" | "status" | "version" | "hoursId" | "hoursVersion" | "workflow">[], hours: { id: string; status: string; reviewNotes: string | null }[]): Promise<boolean> {
  let changed = false;
  for (const work of works) {
    try {
      const row = hours.find((h) => h.id === work.hoursId);
      if (work.version > 0 && (!work.hoursId || (row?.status === "Rejected" && work.version > (work.hoursVersion ?? 0) && work.status === "submitted"))) { await recordHours(work.id); changed = true; }
      else if (row && work.status === "submitted" && workflowOf(work).kind === "service" && ["Approved", "Rejected"].includes(row.status)) { await hoursDecided(row.id, row.status, row.reviewNotes, { id: null, name: "A director" }); changed = true; }
    } catch (error) { console.error("[work] couldn't catch up", work.id, error); }
  }
  return changed;
}

// ── A parent or guardian's permission ──

export async function permissionRequest(token: string) {
  if (!/^[\w-]{20,60}$/.test(token)) return null;
  const work = await prisma.work.findUnique({ where: { guardianToken: token } });
  return work && work.share === "yes" && work.ageGroup === "minor" ? work : null;
}
export async function givePermission(token: string, version: number, name: string) {
  const found = await permissionRequest(token);
  if (!found) throw new WorkError("This link is no longer active. Please ask your child for a new one.", 404);
  if (name.trim().length < 3) throw new WorkError("Enter your full name.", 422);
  await withLock(mine(found.personId), async (tx) => {
    const work = await tx.work.findUniqueOrThrow({ where: { id: found.id } });
    if (work.guardianToken !== token || work.version !== version) throw new WorkError("This work was updated after you opened the page. Please reload it to see the latest version.");
    if (work.guardianAt) return;
    await tx.work.update({ where: { id: work.id }, data: { guardianName: name.trim().slice(0, 120), guardianAt: new Date() } });
    await event(tx, { workId: work.id, kind: "permission", actor: { id: null, name: "Parent or guardian" }, version });
  });
}

/** Send one file. Only after the caller has checked who's asking. The browser never guesses its type or keeps a shared copy. */
export async function fileResponse(workId: string, fileId: string): Promise<Response> {
  const file = await prisma.workFile.findFirst({ where: { id: fileId, workId } });
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.data), { headers: {
    // Chrome won't show a PDF in a sandbox, and its own viewer already keeps PDFs apart from the page.
    ...(file.type === "application/pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; sandbox" }),
    "Content-Type": file.type, "Content-Disposition": `inline; filename="${file.name.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=300", "Referrer-Policy": "no-referrer",
  } });
}
