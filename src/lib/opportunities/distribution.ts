import "server-only";
import type { Prisma } from "@prisma/client";
import { BRAND } from "@omelora/sunrise/brand";
import { prisma } from "@/lib/prisma";
import { about, checksFor, fileFor, folder, KOLIBRI, LIBRARY, MANIFEST, offlineResult, stableId, type BatchItem, type Check } from "./batch";
import { MOST_AT_ONCE, type Suggestion } from "./ai";
import { OPPORTUNITIES, opportunityFor } from "./catalog";
import { csv } from "./csv";
import { creditLines, documentFor } from "./document";
import type { Director } from "./review";
import { COUNTS, ids, isWebAddress, present, str, type CountKey } from "./schema";
import { COLLECTIONS, licenseOf } from "./status";
import { dataOf, event, json, WorkError, workflowOf } from "./work";
import { workflow, WORKFLOWS } from "./workflows";
import { zip } from "./zip";

const RESOURCES: string[] = Object.values(WORKFLOWS).filter((w) => w.kind === "resource").map((w) => w.id);
/** The ids in an address or a form, without repeats or anything odd. */
export const idsIn = (list: string[]) => [...new Set(list.flatMap((v) => v.split(",")).filter((v) => /^[a-z0-9]{10,40}$/i.test(v)))];

// ── AI review ──

export const forReview = (list: string[]) => prisma.work.findMany({ where: { id: { in: list.slice(0, MOST_AT_ONCE) }, version: { gt: 0 }, workflow: { in: RESOURCES } }, orderBy: [{ workflow: "asc" }, { submittedAt: "asc" }] });
/** Keeps the suggestions with the version they're about. No decision, hours or publication changes. */
export async function keepSuggestions(by: Director, reviews: Suggestion[]) {
  await prisma.$transaction(async (tx) => {
    for (const r of reviews) {
      const work = await tx.work.findUnique({ where: { id: r.id }, select: { version: true, title: true } });
      if (work?.version !== r.version) throw new WorkError(`"${work?.title ?? "A submission"}" changed while you were reading these. Prepare a new package for it.`);
      await event(tx, { workId: r.id, kind: "ai", actor: by, version: r.version, internal: true, data: r });
    }
  });
}

// ── Batches ──

/** The steps for each destination, in order. Being uploaded, published, sent on and accepted are four different things. */
export const STEPS = {
  kolibri: [["uploadedAt", "Uploaded to Kolibri Studio"], ["publishedAt", "Channel published"], ["communityAt", "Sent to the Community Library"], ["acceptedAt", "Accepted by the Community Library"]],
  other: [["uploadedAt", "Sent to the organization"], ["publishedAt", "Published"], ["acceptedAt", "Accepted"]],
} as const;
type Step = (typeof STEPS)["kolibri"][number][0];
export const stepsFor = (destination: string) => (destination === KOLIBRI ? STEPS.kolibri : STEPS.other);
export const placeName = (destination: string) => (destination === KOLIBRI ? `${LIBRARY.name} on Kolibri` : destination);
export const DESTINATIONS = [KOLIBRI, ...new Set(OPPORTUNITIES.filter((o) => WORKFLOWS[o.workflow].kind === "resource" && o.workflow !== "accessibility").map((o) => o.destination))].filter((d, i, all) => d === KOLIBRI || (!/kolibri/i.test(d) && all.indexOf(d) === i));

const withWorks = { items: { orderBy: { addedAt: "asc" }, include: { work: true } } } satisfies Prisma.DistributionBatchInclude;
type Batch = Prisma.DistributionBatchGetPayload<{ include: typeof withWorks }>;
export const batches = () => prisma.distributionBatch.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { _count: { select: { items: true } } } });
export const openBatches = () => prisma.distributionBatch.findMany({ where: { uploadedAt: null }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, name: true, destination: true } });

export type Checked = { item: Batch["items"][number]; checks: Check[] };
export async function checkedBatch(id: string): Promise<{ batch: Batch; items: Checked[]; ready: boolean } | null> {
  const batch = await prisma.distributionBatch.findUnique({ where: { id }, include: withWorks });
  if (!batch) return null;
  const earlier = await prisma.distributionItem.findMany({ where: { workId: { in: batch.items.map((i) => i.workId) }, batchId: { not: id }, batch: { destination: batch.destination, uploadedAt: { not: null } } }, select: { workId: true } });
  const all = batch.items.map((i): BatchItem => ({ version: i.version, collection: i.collection, work: { ...i.work, data: dataOf(i.work.data) } }));
  const items = batch.items.map((item, n) => ({ item, checks: checksFor(workflowOf(item.work), all[n], all, batch.destination, earlier.map((e) => e.workId)) }));
  return { batch, items, ready: items.length > 0 && items.every((i) => i.checks.every((c) => c.level !== "stop")) };
}

const unsent = async (db: Prisma.TransactionClient, id: string) => {
  const batch = await db.distributionBatch.findUnique({ where: { id } });
  if (!batch) throw new WorkError("We couldn't find this batch.", 404);
  if (batch.uploadedAt) throw new WorkError("This batch has already been sent, so it can't change. Start a new one instead.");
  return batch;
};
/** Anything can go in, so a director sees what's missing in one place. Only a batch with nothing to fix can be downloaded. */
export async function fillBatch(by: Director, into: { id: string } | { name: string; destination: string }, list: string[]): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const works = await tx.work.findMany({ where: { id: { in: list }, version: { gt: 0 }, workflow: { in: RESOURCES } }, select: { id: true, version: true, collection: true } });
    if (!("id" in into)) {
      if (!into.name) throw new WorkError("Give this batch a name.");
      if (!DESTINATIONS.includes(into.destination)) throw new WorkError("Choose where this batch is going.");
    }
    const batch = "id" in into ? await unsent(tx, into.id) : await tx.distributionBatch.create({ data: { name: into.name, destination: into.destination, createdBy: by.name } });
    await tx.distributionItem.createMany({ data: works.map((w) => ({ batchId: batch.id, workId: w.id, version: w.version, collection: w.collection })), skipDuplicates: true });
    await tx.distributionBatch.update({ where: { id: batch.id }, data: { exportedAt: null } });
    return batch.id;
  });
}
export const removeItem = (id: string, workId: string) => prisma.$transaction(async (tx) => { await unsent(tx, id); await tx.distributionItem.deleteMany({ where: { batchId: id, workId } }); await tx.distributionBatch.update({ where: { id }, data: { exportedAt: null } }); });
export const placeItem = (id: string, workId: string, collection: string) => prisma.$transaction(async (tx) => {
  await unsent(tx, id);
  if (!(COLLECTIONS as readonly string[]).includes(collection)) throw new WorkError("Choose one of our collections.");
  await tx.distributionItem.updateMany({ where: { batchId: id, workId }, data: { collection } });
  await tx.work.update({ where: { id: workId }, data: { collection } });
  await tx.distributionBatch.update({ where: { id }, data: { exportedAt: null } });
});
export const deleteBatch = (id: string) => prisma.$transaction(async (tx) => { await unsent(tx, id); await tx.distributionBatch.delete({ where: { id } }); });

/** Writes down something a director did or heard. Each resource gets the same record as if it had been sent on its own. */
export async function recordStep(by: Director, id: string, step: string, on: string, url: string) {
  const at = new Date(`${on}T12:00:00Z`), checked = await checkedBatch(id);
  if (!checked) throw new WorkError("We couldn't find this batch.", 404);
  const { batch, ready } = checked, steps = stepsFor(batch.destination), n = steps.findIndex(([k]) => k === step), before = n > 0 ? steps[n - 1] : null, organization = placeName(batch.destination);
  if (n < 0) throw new WorkError("Choose what happened.");
  if (Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 24 * 3600_000) throw new WorkError("Choose the date it happened. It can't be in the future.");
  if (url && !isWebAddress(url)) throw new WorkError("Enter a full web address that starts with https://.");
  if (n === 0 && (!ready || !batch.exportedAt)) throw new WorkError("Download the finished package first, so we know exactly what was sent.");
  // An organization can accept something it hasn't published, so only Kolibri's steps have to follow each other.
  if (before && !batch[before[0] as Step] && (batch.destination === KOLIBRI || !batch.uploadedAt)) throw new WorkError(`Record "${before[1]}" first.`);
  await prisma.$transaction(async (tx) => {
    await tx.distributionBatch.update({ where: { id }, data: { [step]: at, ...(url ? { channelUrl: url } : {}) } });
    // The Community Library decides about the channel, so that isn't recorded as each resource being accepted.
    const own = batch.destination === KOLIBRI && (step === "communityAt" || step === "acceptedAt") ? null : ({ uploadedAt: "submittedAt", publishedAt: "publishedAt", acceptedAt: "acceptedAt" } as Record<string, string>)[step];
    if (own) for (const { item } of checked.items) {
      const data = { [own]: at, version: item.version, ...(url ? { url } : {}) };
      await tx.workDelivery.upsert({ where: { workId_organization: { workId: item.workId, organization } }, update: data, create: { workId: item.workId, organization, createdBy: by.name, ...data } });
      await event(tx, { workId: item.workId, kind: own === "submittedAt" ? "delivered" : own === "publishedAt" ? "published" : "accepted", actor: by, version: item.version, note: organization, internal: true });
    }
  }, { timeout: 30_000 });
  return { works: checked.items.map((i) => i.item.workId), where: organization };
}

/** Everything someone needs to upload a batch by hand, or with scripts/kolibri/chef.py. Nothing is uploaded from here. */
export async function packageFor(by: Director, id: string): Promise<{ name: string; bytes: Buffer }> {
  const found = await checkedBatch(id);
  if (!found) throw new WorkError("We couldn't find this batch.", 404);
  const { batch, items } = found, kolibri = batch.destination === KOLIBRI;
  if (!found.ready) throw new WorkError("Some of this batch still needs fixing before you can download it.");
  const files: { name: string; data: Buffer }[] = [], table: string[][] = [], resources: unknown[] = [], credits: string[] = [], report: string[] = [];
  for (const { item, checks } of items) {
    const { work } = item, w = workflowOf(work), d = dataOf(work.data), info = about(w, d), topic = item.collection ?? w.label, license = licenseOf(w.id, d), attribution = creditLines(w, d, work.credit).join(" ");
    const paths = { student: "", teacher: "" };
    for (const audience of ["student", "teacher"] as const) {
      const upload = d.how === "upload" ? ids(audience === "student" ? d.pdf : d.key)[0] : undefined;
      if (d.how === "upload" && !upload) continue;
      if (audience === "teacher" && !upload && !present(w, d, ["teacher"]).length) continue;
      const made = upload ? await prisma.workFile.findFirst({ where: { id: upload, workId: work.id }, select: { data: true, type: true } }).then((f) => f && { bytes: Buffer.from(f.data), type: f.type }) : await documentFor(work, audience, item.version);
      if (!made) throw new WorkError(`We couldn't open the file for "${work.title}". Please check the submission.`);
      if (!made.type.startsWith("application/pdf")) throw new WorkError(`"${work.title}" uses letters our PDF maker can't draw. Open its ${audience} copy, save it as a PDF, and add it to ${placeName(batch.destination)} yourself.`);
      paths[audience] = `${audience === "student" ? "students" : "teachers"}/${folder(topic)}/${fileFor(work.title, work.id, audience === "teacher" ? "-teacher.pdf" : ".pdf")}`;
      files.push({ name: paths[audience], data: made.bytes });
    }
    const source = str(d.sourceUrl) || str(d.sim), offline = offlineResult(w, d);
    table.push([stableId(work.id), String(item.version), kolibri ? LIBRARY.name : batch.destination, topic, work.title, info.language, info.level, info.objective, paths.student, paths.teacher, work.credit ?? "", license, source, attribution, offline, "Approved by a director"]);
    resources.push({ id: stableId(work.id), version: item.version, topic, title: work.title, description: info.objective, language: info.language, level: info.level, student: paths.student, teacher: paths.teacher || null, credit: work.credit ?? BRAND.name, license, source: source || null, attribution });
    credits.push(`${work.title}\n${attribution || `Collected by volunteers at ${BRAND.name}.`}\nLicense: ${w.publishes ? license : "See each resource in the collection"}\n`);
    report.push(`PASSED  ${work.title} (${stableId(work.id)}, version ${item.version})`, ...checks.map((c) => `        Please check: ${c.message}`));
  }
  const made = new Date().toISOString();
  const text = (s: string) => Buffer.from(`${s}\n`, "utf8");
  files.unshift(
    { name: "START-HERE.txt", data: text([`${batch.name}`, `For ${placeName(batch.destination)}. ${items.length} ${items.length === 1 ? "resource" : "resources"}, prepared ${made.slice(0, 10)}.`, "", "Nothing has been uploaded yet.", "",
      ...(kolibri ? [`1. Open studio.learningequality.org and the channel called "${LIBRARY.name}".`, "2. Make one folder for each folder inside \"students\".", "3. Upload the student PDFs. Copy each title, description, language, license and author from manifest.csv.", "4. Upload the PDFs in \"teachers\" to the same folders, and set \"Visible to\" to Coaches. They hold the answers.", "5. Publish the channel, then record each step in Bridge.", "", "You can also upload everything at once with scripts/kolibri/chef.py in the Bridge repository. It needs a Kolibri Studio token."]
        : ["1. Read validation-report.txt.", "2. Send the files in \"students\" and \"teachers\" the way the organization asks for them, using the details in manifest.csv.", "3. Record each step in Bridge."])].join("\n")) },
    { name: "manifest.csv", data: Buffer.from(csv(MANIFEST, table), "utf8") },
    { name: "manifest.json", data: text(JSON.stringify({ format: 1, batch: batch.id, name: batch.name, channel: kolibri ? { title: LIBRARY.name, domain: LIBRARY.domain, id: LIBRARY.channelId } : null, destination: placeName(batch.destination), resources }, null, 2)) },
    { name: "ATTRIBUTION.txt", data: text(credits.join("\n")) },
    { name: "validation-report.txt", data: text([`Checked ${made}`, "Approval, version, permission, license, details, copies, offline use and files were checked for each resource.", "", ...report].join("\n")) },
  );
  const bytes = zip(files);
  await prisma.distributionBatch.update({ where: { id }, data: { exportedAt: new Date() } });
  for (const { item } of items) await event(prisma, { workId: item.workId, kind: "exported", actor: by, version: item.version, note: batch.name, internal: true });
  return { name: `${folder(batch.name).toLowerCase()}.zip`, bytes };
}

// ── Impact ──

export const USAGE = { installs: "Devices or servers it was installed on", students: "Students who used it", completions: "Times it was completed" } as const;
export const BASIS = { confirmed: "They counted it", estimated: "They estimated it", potential: "It could reach this many" } as const;

/** Everything comes from approved work, and each resource counts once however many places it went. */
export async function impact() {
  const [approved, people, sent, usage, batchesDone] = await Promise.all([
    prisma.work.findMany({ where: { status: "approved" }, select: { workflow: true, data: true } }),
    prisma.work.findMany({ where: { status: "approved" }, distinct: ["personId"], select: { personId: true } }),
    prisma.workDelivery.findMany({ select: { workId: true, organization: true, submittedAt: true, publishedAt: true, acceptedAt: true, resolvedAt: true } }),
    prisma.workUsage.findMany({ orderBy: { createdAt: "desc" }, include: { work: { select: { id: true, title: true } } } }),
    prisma.distributionBatch.count({ where: { uploadedAt: { not: null } } }),
  ]);
  const totals = Object.fromEntries(Object.keys(COUNTS).map((k) => [k, 0])) as Record<CountKey, number>;
  for (const x of approved) for (const [k, n] of Object.entries(workflow(x.workflow)?.counts(dataOf(x.data)) ?? {})) totals[k as CountKey] += n;
  const unique = (pick: (d: (typeof sent)[number]) => unknown) => new Set(sent.filter(pick).map((d) => d.workId)).size;
  const places = [...new Set(sent.map((d) => d.organization))].sort().map((name) => { const its = sent.filter((d) => d.organization === name), count = (k: "submittedAt" | "publishedAt" | "acceptedAt" | "resolvedAt") => its.filter((d) => d[k]).length; return { name, sent: count("submittedAt"), published: count("publishedAt"), accepted: count("acceptedAt"), resolved: count("resolvedAt") }; });
  return { totals, volunteers: people.length, delivered: unique(() => true), published: unique((d) => d.publishedAt), accepted: unique((d) => d.acceptedAt), places, usage, batches: batchesDone };
}
export type UsageInput = { organization: string; kind: string; count: string; basis: string; source: string; from: string; to: string; note: string; workId: string };
export async function addUsage(by: Director, u: UsageInput) {
  const count = Number(u.count), isDate = (v: string) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (!u.organization) throw new WorkError("Enter the school or organization's name.");
  if (!Object.hasOwn(USAGE, u.kind) || !Object.hasOwn(BASIS, u.basis)) throw new WorkError("Choose what was counted, and how.");
  if (!Number.isInteger(count) || count < 1 || count > 10_000_000) throw new WorkError("Enter a whole number, such as 25.");
  if (!u.source) throw new WorkError("Say where this number came from, such as an email from a teacher.");
  if (!isDate(u.from) || !isDate(u.to) || (u.from && u.to && u.to < u.from)) throw new WorkError("Check the dates. The last day can't be before the first.");
  const work = u.workId ? await prisma.work.findFirst({ where: { id: u.workId, status: "approved" }, select: { id: true } }) : null;
  if (u.workId && !work) throw new WorkError("Choose one of our approved resources.");
  await prisma.workUsage.create({ data: { workId: work?.id ?? null, organization: u.organization, kind: u.kind, count, basis: u.basis, source: u.source, from: u.from || null, to: u.to || null, note: u.note || null, createdBy: by.name } });
}
export const removeUsage = (id: string) => prisma.workUsage.deleteMany({ where: { id } });

// ── Assignments ──

const PREFIX: Record<string, string> = { story: "READ", lesson: "KOL", math: "MATH", lab: "LAB", curation: "CUR", translation: "BOOK", accessibility: "TEXT" };
/** What a new draft starts with, from the assignment's title. */
const startsWith = (id: string, title: string): Record<string, string> => (id === "story" ? { theme: title, language: "English" } : id === "lesson" ? { topic: title, language: "English" } : id === "math" ? { topic: title } : id === "curation" ? { title } : {});
export const topicRoles = OPPORTUNITIES.filter((o) => o.topics);
export const allTopics = () => prisma.workTopic.findMany({ orderBy: [{ activityId: "asc" }, { code: "asc" }], include: { works: { where: { status: { not: "rejected" } }, select: { status: true } } } });
export async function addTopic(by: Director, activityId: string, title: string, detail: string, capacity: number) {
  const o = topicRoles.find((x) => x.activityId === activityId);
  if (!o) throw new WorkError("Choose a role.");
  if (!title) throw new WorkError("Give this assignment a title.");
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) throw new WorkError("Between 1 and 50 people can take an assignment.");
  const prefix = PREFIX[o.workflow];
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('topic-codes'))`;
    const last = Math.max(0, ...(await tx.workTopic.findMany({ where: { code: { startsWith: `${prefix}-` } }, select: { code: true } })).map((t) => Number(t.code!.split("-")[1]) || 0));
    await tx.workTopic.create({ data: { code: `${prefix}-${String(last + 1).padStart(2, "0")}`, activityId, title, detail, capacity, preset: json(startsWith(o.workflow, title)), createdBy: by.name } });
  });
}
export const changeTopic = async (id: string, change: { open?: boolean; capacity?: number }) => {
  if (change.capacity !== undefined && (!Number.isInteger(change.capacity) || change.capacity < 1 || change.capacity > 50)) throw new WorkError("Between 1 and 50 people can take an assignment.");
  await prisma.workTopic.updateMany({ where: { id }, data: change });
};
export const roleTitle = (activityId: string) => opportunityFor(activityId)?.title ?? "Another role";
