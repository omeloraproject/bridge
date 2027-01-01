/** Where a piece of work stands, in the words people see. Used in the browser and on the server. */
export type WorkStatus = "draft" | "submitted" | "in_review" | "changes" | "approved" | "rejected";
export type Stage = "submitted" | "published" | "accepted" | "declined";
export type DeliveryFacts = { organization: string; submittedAt: Date | string | null; publishedAt: Date | string | null; acceptedAt: Date | string | null; declinedAt: Date | string | null };

export const STATUS_LABEL: Record<WorkStatus, string> = { draft: "In progress", submitted: "Submitted", in_review: "Under review", changes: "Changes requested", approved: "Approved", rejected: "Not accepted" };
export const canEdit = (status: string) => status === "draft" || status === "changes";

/** What the volunteer sees. Only published or accepted work says so, never work that was only sent. */
export function statusLabel(work: { status: string; deliveries?: DeliveryFacts[] }): string {
  const sent = work.deliveries ?? [];
  if (work.status === "approved" && sent.some((d) => d.publishedAt || d.acceptedAt)) return sent.some((d) => d.publishedAt) ? "Published" : "Delivered";
  return STATUS_LABEL[work.status as WorkStatus] ?? "In progress";
}
export const statusTone = (label: string) => (["Approved", "Published", "Delivered"].includes(label) ? "success" : label === "Changes requested" ? "warning" : label === "Not accepted" ? "destructive" : label === "In progress" ? "outline" : "default") as "success" | "warning" | "destructive" | "outline" | "default";

/** May we share this outside Omelora? */
export type Permission = "granted" | "private" | "guardian" | "missing";
export function permissionOf(work: { share: string | null; ageGroup: string | null; guardianAt: Date | string | null }, publishes: boolean): Permission {
  if (!publishes) return "granted";
  if (work.share === "no") return "private";
  if (work.share !== "yes") return "missing";
  return work.ageGroup === "adult" || (work.ageGroup === "minor" && work.guardianAt) ? "granted" : work.ageGroup === "minor" ? "guardian" : "missing";
}
export const PERMISSION_LABEL: Record<Permission, string> = { granted: "Permission given", private: "Not for publication", guardian: "Waiting for a parent or guardian", missing: "No permission yet" };

export const COLLECTIONS = ["Foundational Mathematics", "English Reading and Literacy", "Digital Literacy", "Virtual Science Laboratories", "English Language Learning", "Computer Skills and Exam Preparation"] as const;
const BY_SUBJECT: Record<string, (typeof COLLECTIONS)[number]> = {
  Mathematics: COLLECTIONS[0], "English reading and writing": COLLECTIONS[1], "English language learning": COLLECTIONS[4], "Digital literacy": COLLECTIONS[2], "Computer skills": COLLECTIONS[5], "Exam preparation": COLLECTIONS[5], Science: COLLECTIONS[3],
};
/** A first guess at where a resource belongs. A director can change it. */
export const collectionFor = (workflow: string, subject: string): string | null => (workflow === "math" ? COLLECTIONS[0] : workflow === "lab" ? COLLECTIONS[3] : workflow === "story" ? COLLECTIONS[1] : BY_SUBJECT[subject] ?? null);

export const day = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "");

/** The license finished work can carry. Something adapted has to keep its source's terms. */
export function licenseOf(workflow: string, data: Record<string, unknown>): string {
  const from = String((workflow === "translation" ? data.license : data.sourceLicense) ?? "");
  return /-(SA|NC)/.test(from) || from === "Another open license" ? from : "CC BY 4.0";
}
