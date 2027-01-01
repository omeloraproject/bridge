import "server-only";
import type { Application } from "@/lib/airtable";
import { assignApplications, fetchInboxApplications } from "@/lib/airtable/applications";
import { invalidateTable } from "@/lib/airtable/client";
import { fetchDirectors, getPersonById } from "@/lib/airtable/people";
import { sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { isLeaderRole } from "@/lib/roles";
import { BRIDGE_URL } from "@/lib/urls";

const KEY = "volunteer-director";
export type VolunteerDirector = { id: string; name: string };

/** Who new volunteer applications go to, or null when nobody is chosen. Someone who stops being a director stops receiving them. */
export async function volunteerDirector(): Promise<VolunteerDirector | null> {
  const saved = await prisma.staffSetting.findUnique({ where: { key: KEY } });
  return saved ? (await fetchDirectors()).find((d) => d.id === saved.value) ?? null : null;
}
/** For pages. If the choice can't be read, applications still show as they are in Airtable. */
export const volunteerDirectorOrNone = () => volunteerDirector().catch((error) => { console.error("[volunteer director]", error); return null; });

export async function chooseVolunteerDirector(personId: string | null, by: string) {
  if (personId) await prisma.staffSetting.upsert({ where: { key: KEY }, create: { key: KEY, value: personId, updatedBy: by }, update: { value: personId, updatedBy: by } });
  else await prisma.staffSetting.deleteMany({ where: { key: KEY } });
}

const isNew = (a: Application) => a.status === "Submitted" && a.role === "Volunteer" && !a.assigneeIds.length;
/** Applications arrive in Airtable with nobody assigned. They belong to the Volunteer Director from then on, even before Airtable says so. */
export const withDirector = (applications: Application[], director: VolunteerDirector | null) => (director ? applications.map((a) => (isNew(a) ? { ...a, assigneeIds: [director.id] } : a)) : applications);

/** Saves the Volunteer Director on every new application, then sends them one email about all of it. Ones already assigned to someone stay theirs. */
export async function assignNewApplications(): Promise<number> {
  const director = await volunteerDirector();
  if (!director) return 0;
  invalidateTable("Applications");
  const ids = (await fetchInboxApplications()).filter(isNew).map((a) => a.id);
  if (!ids.length) return 0;
  await assignApplications(ids, director.id);
  const person = await getPersonById(director.id), to = person?.fields.Email?.trim(), n = ids.length;
  if (!to || !isLeaderRole(person?.role)) return n;
  await sendMail({
    to, subject: n === 1 ? "A volunteer application is ready for your review" : `${n} volunteer applications are ready for your review`,
    heading: n === 1 ? "You have a new application to review" : `You have ${n} applications to review`,
    body: [`Hi ${person?.firstName || "there"}, ${n === 1 ? "a volunteer application has" : `${n} volunteer applications have`} been assigned to you. Please review each one within a week of the day it was submitted.`],
    action: { label: "Review applications", url: `${BRIDGE_URL}/review-applications` }, footer: "You're receiving this email because you're our Volunteer Director.",
  }).catch((error) => console.error("[volunteer director] email", error));
  return n;
}
