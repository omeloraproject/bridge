import "server-only";
import type { Application } from "@/lib/airtable";
import { assignApplications, fetchInboxApplications } from "@/lib/airtable/applications";
import { invalidateTable } from "@/lib/airtable/client";
import { fetchDirectors, getPersonById } from "@/lib/airtable/people";
import { sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { isLeaderRole } from "@/lib/roles";
import { BRIDGE_URL } from "@/lib/urls";
import { turnOf } from "@/lib/volunteerShare";

const KEY = "volunteer-director";
export type VolunteerDirector = { id: string; name: string };

/** Who new volunteer applications go to, taking turns. Empty when nobody is chosen. Someone who stops being a director stops receiving them. */
export async function volunteerDirectors(): Promise<VolunteerDirector[]> {
  const saved = await prisma.staffSetting.findUnique({ where: { key: KEY } });
  if (!saved) return [];
  const directors = await fetchDirectors();
  return saved.value.split(",").flatMap((id) => directors.find((d) => d.id === id) ?? []);
}
/** For pages. If the choice can't be read, applications still show as they are in Airtable. */
export const volunteerDirectorsOrNone = () => volunteerDirectors().catch((error) => { console.error("[volunteer director]", error); return []; });

/** Saved as one setting, with their ids separated by commas. */
export async function chooseVolunteerDirectors(personIds: string[], by: string) {
  const value = personIds.join(",");
  if (value) await prisma.staffSetting.upsert({ where: { key: KEY }, create: { key: KEY, value, updatedBy: by }, update: { value, updatedBy: by } });
  else await prisma.staffSetting.deleteMany({ where: { key: KEY } });
}

const isNew = (a: Application) => a.status === "Submitted" && a.role === "Volunteer" && !a.assigneeIds.length;
/** Applications arrive in Airtable with nobody assigned. Each belongs to one of the Volunteer Directors from then on, even before Airtable says so. */
export const withDirector = (applications: Application[], directors: VolunteerDirector[]) => applications.map((a) => { const whose = isNew(a) ? turnOf(a, directors) : null; return whose ? { ...a, assigneeIds: [whose.id] } : a; });

/** Saves a Volunteer Director on every new application, then sends each of them one email about all of theirs. Ones already assigned to someone stay theirs. */
export async function assignNewApplications(): Promise<number> {
  const directors = await volunteerDirectors();
  if (!directors.length) return 0;
  invalidateTable("Applications");
  const fresh = (await fetchInboxApplications()).filter(isNew);
  let assigned = 0, failed: unknown;
  for (const director of directors) {
    const ids = fresh.filter((a) => turnOf(a, directors) === director).map((a) => a.id);
    // One person's trouble mustn't stop the others from getting theirs.
    if (ids.length) await assignTo(director, ids).then(() => { assigned += ids.length; }, (error) => { failed = error; console.error("[volunteer director] assigning", director.id, error); });
  }
  if (failed && !assigned) throw failed;
  return assigned;
}

async function assignTo(director: VolunteerDirector, ids: string[]) {
  await assignApplications(ids, director.id);
  const person = await getPersonById(director.id), to = person?.fields.Email?.trim(), n = ids.length;
  if (!to || !isLeaderRole(person?.role)) return;
  await sendMail({
    to, subject: n === 1 ? "A volunteer application is ready for your review" : `${n} volunteer applications are ready for your review`,
    heading: n === 1 ? "You have a new application to review" : `You have ${n} applications to review`,
    body: [`Hi ${person?.firstName || "there"}, ${n === 1 ? "a volunteer application has" : `${n} volunteer applications have`} been assigned to you. Please review each one within a week of the day it was submitted.`],
    action: { label: "Review applications", url: `${BRIDGE_URL}/review-applications` }, footer: "You're receiving this email because you're a Volunteer Director.",
  }).catch((error) => console.error("[volunteer director] email", error));
}
