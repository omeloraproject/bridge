import "server-only";
import type { Prisma, Work } from "@prisma/client";
import { getPersonById } from "@/lib/airtable/people";
import { updateRecord } from "@/lib/airtable/client";
import { withLock } from "@/lib/clubs/db";
import { currentDirector } from "@/lib/directorAuth";
import { emailLink } from "@/lib/links";
import { trySendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { OPPORTUNITIES, opportunityFor } from "./catalog";
import { isWebAddress } from "./schema";
import { COLLECTIONS, permissionOf } from "./status";
import { event, WorkError, workflowOf } from "./work";
import { WORKFLOWS } from "./workflows";

export type Director = { id: string | null; name: string };
/** The director saving something, checked against Airtable right now. */
export async function director(): Promise<Director> {
  const who = await currentDirector({ fresh: true });
  if (!who) throw new WorkError("Only directors can do this.", 403);
  const person = who.personId ? await getPersonById(who.personId) : null;
  return { id: who.personId ?? null, name: [person?.fields["First Name"], person?.fields["Last Name"]].filter(Boolean).join(" ") || "A director" };
}

// ── The list ──

const ALL = Object.values(WORKFLOWS), RESOURCES: string[] = ALL.filter((w) => w.kind === "resource").map((w) => w.id);
export const SHOW = [["waiting", "To review"], ["changes", "Changes requested"], ["approved", "Approved"], ["rejected", "Not accepted"], ["all", "All"]] as const;
export const SENT = [["ready", "Ready to send"], ["permission", "Needs permission"], ["sent", "Sent, no reply yet"], ["published", "Published"], ["accepted", "Accepted"], ["declined", "Declined"]] as const;
export type Filters = { show?: string; role?: string; org?: string; by?: string; sent?: string; find?: string; page?: string };
export const PAGE = 40;

/** Work nobody has sent in yet is private to its author, so it's never listed. */
const sentIn: Prisma.WorkWhereInput = { version: { gt: 0 }, workflow: { in: RESOURCES } };
const WAITING: Prisma.WorkWhereInput = { ...sentIn, status: { in: ["submitted", "in_review"] } };
export const waitingCount = () => prisma.work.count({ where: WAITING });

export function whereFor(f: Filters): Prisma.WorkWhereInput {
  const show = f.sent ? "approved" : f.show || "waiting", and: Prisma.WorkWhereInput[] = [];
  const publishing: string[] = ALL.filter((w) => w.publishes).map((w) => w.id), may: Prisma.WorkWhereInput = { OR: [{ workflow: { notIn: publishing } }, { share: "yes", ageGroup: "adult" }, { share: "yes", ageGroup: "minor", guardianAt: { not: null } }] };
  if (show === "waiting") and.push({ status: { in: ["submitted", "in_review"] } }); else if (show !== "all") and.push({ status: show });
  if (f.role) and.push({ activityId: f.role });
  if (f.org) and.push({ activityId: { in: OPPORTUNITIES.filter((o) => o.organization === f.org).map((o) => o.activityId) } });
  if (f.by) and.push({ reviewerId: f.by === "none" ? null : f.by });
  if (f.sent === "ready") and.push(may, { deliveries: { none: {} } });
  if (f.sent === "permission") and.push({ share: "yes", ageGroup: "minor", guardianAt: null });
  if (f.sent === "sent") and.push({ deliveries: { some: { publishedAt: null, acceptedAt: null, declinedAt: null } } });
  if (f.sent === "published") and.push({ deliveries: { some: { publishedAt: { not: null } } } });
  if (f.sent === "accepted") and.push({ deliveries: { some: { acceptedAt: { not: null } } } });
  if (f.sent === "declined") and.push({ deliveries: { some: { declinedAt: { not: null } } } });
  const find = f.find?.trim().slice(0, 100);
  if (find) and.push({ OR: [{ title: { contains: find, mode: "insensitive" } }, { personName: { contains: find, mode: "insensitive" } }] });
  return { ...sentIn, AND: and };
}
/** Longest wait first while it's waiting, and newest first everywhere else. */
export async function listWork(f: Filters) {
  const where = whereFor(f), page = Math.max(1, Number(f.page) || 1), waiting = !f.sent && (f.show || "waiting") === "waiting";
  const [works, total, reviewers] = await Promise.all([
    prisma.work.findMany({ where, orderBy: [{ submittedAt: waiting ? "asc" : "desc" }, { id: "asc" }], skip: (page - 1) * PAGE, take: PAGE, include: { deliveries: true } }),
    prisma.work.count({ where }),
    prisma.work.findMany({ where: { ...sentIn, reviewerId: { not: null } }, distinct: ["reviewerId"], select: { reviewerId: true, reviewerName: true } }),
  ]);
  return { works, total, page, reviewers: reviewers.map((r) => ({ id: r.reviewerId!, name: r.reviewerName ?? "A director" })) };
}

// ── Decisions ──

/** Every change waits its turn, and goes to the version the director was reading. */
async function change<T>(workId: string, version: number | null, run: (tx: Prisma.TransactionClient, work: Work) => Promise<T>): Promise<T> {
  const found = await prisma.work.findFirst({ where: { id: workId, version: { gt: 0 } }, select: { personId: true } });
  if (!found) throw new WorkError("We couldn't find this submission.", 404);
  return withLock(`work:${found.personId}`, async (tx) => {
    const work = await tx.work.findUniqueOrThrow({ where: { id: workId } });
    if (version !== null && work.version !== version) throw new WorkError("The volunteer sent in a newer version while this page was open. Reload it to review the latest one.");
    return run(tx, work);
  });
}

export const assign = (by: Director, workId: string, mine: boolean) => change(workId, null, async (tx, work) => {
  const start = mine && work.status === "submitted";
  await tx.work.update({ where: { id: workId }, data: { reviewerId: mine ? by.id : null, reviewerName: mine ? by.name : null, ...(start ? { status: "in_review" } : !mine && work.status === "in_review" ? { status: "submitted" } : {}) } });
  if (start) await event(tx, { workId, kind: "in_review", actor: by, version: work.version });
});

export const DECISIONS = ["approved", "changes", "rejected"] as const;
export type Decision = (typeof DECISIONS)[number];
/** Whether the work itself is ready. It never touches anyone's hours, and it doesn't publish anything. */
export async function decide(by: Director, workId: string, version: number, decision: Decision, note: string, email: boolean) {
  if (decision !== "approved" && note.trim().length < 10) throw new WorkError("Tell the volunteer what to change or why, in a sentence or two.");
  const work = await change(workId, version, async (tx, work) => {
    if (workflowOf(work).kind !== "resource") throw new WorkError("Service hours are decided in Review Hours.");
    if (work.status === "changes") throw new WorkError("This is back with the volunteer. You can review it again once they've sent it in.");
    if (work.status === decision) throw new WorkError("This decision has already been saved.");
    const next = await tx.work.update({ where: { id: workId }, data: { status: decision, approvedVersion: decision === "approved" ? version : null, decidedAt: new Date(), reviewerId: by.id, reviewerName: by.name } });
    await event(tx, { workId, kind: decision, actor: by, version, note: note.trim().slice(0, 5000) });
    return next;
  });
  // Airtable keeps one row for the work. If this fails the decision still stands.
  if (work.submissionId) await updateRecord("Submissions", work.submissionId, { Status: decision === "approved" ? "Approved" : "Submitted" }).catch((e) => console.error("[work] submission status", workId, e));
  if (email) await tell(work, decision, note.trim());
}
async function tell(work: Work, decision: Decision, note: string) {
  const person = await getPersonById(work.personId).catch(() => null), to = person?.fields.Email?.trim(), role = opportunityFor(work.activityId);
  if (!to) return;
  const title = `"${work.title}"`;
  await trySendMail({
    to, subject: decision === "approved" ? `Your work on ${work.title} was approved` : decision === "changes" ? `A few changes for ${work.title}` : `An update on ${work.title}`,
    heading: decision === "approved" ? "Your work was approved" : decision === "changes" ? "We have a few suggestions" : "We can't use this one",
    body: [
      `Hi ${person?.firstName || "there"},`,
      decision === "approved" ? `Thank you for your work as a ${role?.title ?? "volunteer"}. We've reviewed ${title}, and it's approved.` : decision === "changes" ? `Thank you for sending in ${title}. We'd like you to make a few changes before we approve it.` : `Thank you for sending in ${title}. After reviewing it, we've decided not to use it.`,
      ...(note ? [note] : []), "Your service hours are reviewed separately, so you'll hear about those on their own.",
    ],
    action: { label: decision === "changes" ? "Make your changes" : "Open your work", url: emailLink(`/activities/${work.claimId}/work/${work.id}`) },
  });
}

export const addNote = (by: Director, workId: string, note: string) => change(workId, null, async (tx, work) => {
  if (!note.trim()) throw new WorkError("Write a note first.");
  await event(tx, { workId, kind: "note", actor: by, version: work.version, note: note.trim().slice(0, 5000), internal: true });
});
export const setCollection = (workId: string, collection: string) => change(workId, null, async (tx) => {
  if (collection && !(COLLECTIONS as readonly string[]).includes(collection)) throw new WorkError("Choose one of our collections.");
  await tx.work.update({ where: { id: workId }, data: { collection: collection || null } });
});

// ── Where it went ──

export const STAGES = { submitted: { label: "We sent it", at: "submittedAt", kind: "delivered" }, published: { label: "It's published", at: "publishedAt", kind: "published" }, accepted: { label: "They accepted it", at: "acceptedAt", kind: "accepted" }, declined: { label: "They declined it", at: "declinedAt", kind: "declined" }, resolved: { label: "They fixed what we reported", at: "resolvedAt", kind: "resolved" } } as const;
export type StageKey = keyof typeof STAGES;
export type DeliveryInput = { organization: string; stage: StageKey; on: string; url: string; reference: string };
/** Why this can't leave Omelora yet, or null. */
export const blockedFrom = (work: Work): string | null => work.status !== "approved" || work.approvedVersion !== work.version ? "Only approved work can be shared." : permissionOf(work, workflowOf(work).publishes) !== "granted" ? "We don't have permission to publish this yet." : null;

/** Says what a person did or heard. Nothing here contacts anyone. */
export async function recordDelivery(by: Director, workId: string, input: DeliveryInput) {
  const organization = input.organization.trim().slice(0, 120), stage = STAGES[input.stage], on = new Date(`${input.on}T12:00:00Z`);
  if (!organization) throw new WorkError("Enter the organization's name.");
  if (!stage) throw new WorkError("Choose what happened.");
  if (Number.isNaN(on.getTime()) || on.getTime() > Date.now() + 24 * 3600_000) throw new WorkError("Choose the date it happened. It can't be in the future.");
  if (input.url && !isWebAddress(input.url)) throw new WorkError("Enter a full web address that starts with https://.");
  await change(workId, null, async (tx, work) => {
    const before = await tx.workDelivery.findUnique({ where: { workId_organization: { workId, organization } } }), blocked = blockedFrom(work);
    // A reply about something already sent can always be written down. Sending or publishing needs approval and permission today.
    if (blocked && (!before || input.stage === "submitted" || input.stage === "published")) throw new WorkError(blocked);
    const data = { [stage.at]: on, ...(input.url ? { url: input.url.trim() } : {}), ...(input.reference.trim() ? { reference: input.reference.trim().slice(0, 300) } : {}), ...(input.stage === "accepted" || input.stage === "published" ? { declinedAt: null } : {}), ...(!blocked ? { version: work.version } : {}) };
    await tx.workDelivery.upsert({ where: { workId_organization: { workId, organization } }, update: data, create: { workId, organization, version: work.version, createdBy: by.name, ...data } });
    await event(tx, { workId, kind: stage.kind, actor: by, version: work.version, note: organization, internal: true });
  });
}
/** Only sent when a director asks for it. */
export async function tellPublished(workIds: string[], where: string, url: string) {
  for (const work of await prisma.work.findMany({ where: { id: { in: workIds } } })) {
    const person = await getPersonById(work.personId).catch(() => null), to = person?.fields.Email?.trim();
    if (to) await trySendMail({ to, subject: `${work.title} has been published`, heading: "Your work is published", body: [`Hi ${person?.firstName || "there"},`, `"${work.title}" is now published by ${where}, where anyone can use it for free. Thank you for making it.`, ...(url ? [`You can see it here: ${url}`] : [])], action: { label: "Open your work", url: emailLink(`/activities/${work.claimId}/work/${work.id}`) } });
  }
}
export const removeDelivery = (by: Director, workId: string, id: string) => change(workId, null, async (tx, work) => {
  const gone = await tx.workDelivery.findFirst({ where: { id, workId } });
  if (!gone) return;
  await tx.workDelivery.delete({ where: { id } });
  await event(tx, { workId, kind: "undelivered", actor: by, version: work.version, note: gone.organization, internal: true });
});
