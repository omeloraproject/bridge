import { str, type Data, type Workflow } from "./schema.ts";
import { licenseOf, permissionOf } from "./status.ts";

/** What has to be true before a batch of approved work leaves Omelora, and what goes with it. */
export const LIBRARY = { name: "Omelora Learning Library", domain: "omelora.org", channelId: "omelora-learning-library" } as const;
export const KOLIBRI = "kolibri";

export type BatchWork = { id: string; title: string; status: string; version: number; approvedVersion: number | null; share: string | null; ageGroup: string | null; guardianAt: Date | string | null; credit: string | null; materialHash: string | null; data: Data };
export type BatchItem = { version: number; collection: string | null; work: BatchWork };
export type Check = { level: "stop" | "look"; message: string };

/** The same everywhere, forever, so uploading again updates a resource instead of adding a copy. */
export const stableId = (workId: string) => `omelora-${workId}`;
export const about = (w: Workflow, d: Data) => ({
  // Math lessons and labs are only asked for in English.
  language: str(d.language) || str(d.to) || (w.sections.some((s) => s.fields.some((f) => f.key === "language" || f.key === "to")) ? "" : "English"),
  level: str(d.level) || str(d.grade) || str(d.audience), objective: str(d.objective) || str(d.theme) || (w.id === "translation" ? `A translation of "${str(d.sourceTitle)}"` : w.id === "curation" ? `For ${str(d.audience)}` : ""),
});
export const offlineResult = (w: Workflow, d: Data) => (w.id === "story" || w.id === "translation" ? "Works offline (PDF)" : d.offline === true ? "Tested offline by the volunteer" : "Not confirmed");

/** "stop" has to be fixed first. "look" is for a person to think about. */
export function checksFor(w: Workflow, item: BatchItem, all: BatchItem[], destination: string, sentBefore: string[] = []): Check[] {
  const { work } = item, d = work.data, out: Check[] = [], stop = (message: string) => out.push({ level: "stop", message }), look = (message: string) => out.push({ level: "look", message }), kolibri = destination === KOLIBRI;
  if (w.kind !== "resource" || w.id === "accessibility" || (kolibri && !w.publishes)) { stop(w.id === "accessibility" ? "Accessibility reports are sent to OpenStax one at a time, from the submission's own page." : "This kind of work doesn't go in the library."); return out; }
  if (work.status !== "approved" || work.approvedVersion !== work.version) stop("It isn't approved.");
  else if (item.version !== work.version) stop(`This batch has version ${item.version}, and version ${work.version} is the approved one. Remove it and add it again.`);
  const permission = permissionOf(work, w.publishes);
  if (permission === "private") stop("The volunteer asked us not to publish it."); else if (permission === "guardian") stop("A parent or guardian hasn't given permission yet."); else if (permission !== "granted") stop("We don't have permission to publish it.");
  const license = licenseOf(w.id, d), info = about(w, d);
  if (/not sure/i.test(`${str(d.license)}${str(d.sourceLicense)}`)) stop("The license of its source isn't known."); else if (license === "Another open license") stop("Its source has a license we don't recognize. Check whether we may share it, and ask the volunteer for the exact license.");
  else if (/NC/.test(license)) look(`Its source is licensed ${license}, so nobody may sell it. Check that the destination accepts that.`); else if (/SA/.test(license)) look(`Its source is licensed ${license}, so it has to be shared under the same license.`);
  if (w.publishes && !work.credit?.trim()) stop("It has no name to credit."); if (!work.title.trim() || /^untitled/i.test(work.title)) stop("It has no title.");
  if (!info.language) stop("It has no language."); if (!info.level) look("It has no grade or reading level."); if (!info.objective) look("It has no learning objective or description.");
  if (kolibri && !item.collection) stop("Choose a library collection for it.");
  if (w.publishes && offlineResult(w, d) === "Not confirmed") stop("Nobody has confirmed that it works offline.");
  if (w.id === "lab" && kolibri) look("Students also need the PhET simulation. Add it from Kolibri's PhET channel, next to this lab.");
  if (work.materialHash && all.some((x) => x !== item && x.work.materialHash === work.materialHash)) stop("Another resource in this batch has the same content.");
  if (sentBefore.includes(work.id)) look("An earlier batch already included it. Uploading it again updates the same resource.");
  return out;
}

export const MANIFEST = ["Stable ID", "Version", "Channel", "Topic", "Title", "Language", "Level", "Objective", "Student filename", "Teacher filename", "Creator credit", "License", "Source URL", "Attribution", "Offline test result", "Review status"];
/** A safe folder name. */
export const folder = (s: string) => s.normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "Other";
/** A file name that can't clash, even when two people choose the same title. */
export const fileFor = (title: string, workId: string, end: string) => `${folder(title).slice(0, 60).toLowerCase()}-${workId.slice(-6)}${end}`;
