import type { Activity, Application, HoursRequest } from "@/lib/airtable";
import { toReviewActivity } from "@/components/reviews/activities/activity";
import type { ReviewActivity } from "@/components/reviews/activities/types";
import { prefetchResource } from "@/lib/useCachedResource";
import type { VolunteerRecord } from "@/lib/volunteerRecord";

/** What each director page loads, in one place so it can also be loaded before the page is opened. */
async function getJson<T>(url: string, problem: string): Promise<T> {
  const response = await fetch(url);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || problem);
  return body as T;
}

export const loadHours = async (status: string) =>
  (await getJson<{ hours?: HoursRequest[] }>(`/api/hours?status=${encodeURIComponent(status)}`, "Failed to load hours")).hours ?? [];

/** `next` is set while there are more to load. `assignees` is each assigned director's name, by ID. Only the Executive Director gets it, since everyone else only sees their own. */
export type ApplicationList = { rows: Application[]; next: string | null; assignees?: Record<string, string>; /** Everyone it could be assigned to. */ directors?: { id: string; name: string }[]; /** Who new volunteer applications go to. */ volunteerDirector?: { id: string; name: string } | null };
export async function loadApplications(status: string, after?: string): Promise<ApplicationList> {
  const query = new URLSearchParams({ status, ...(after ? { after } : {}) });
  const body = await getJson<{ applications?: Application[]; next?: string | null; assignees?: Record<string, string>; directors?: { id: string; name: string }[]; volunteerDirector?: { id: string; name: string } | null }>(`/api/applications?${query}`, "Failed to load applications");
  return { rows: body.applications ?? [], next: body.next ?? null, assignees: body.assignees, directors: body.directors, volunteerDirector: body.volunteerDirector };
}

export const loadActivities = async () =>
  (await getJson<{ activities: Activity[] }>("/api/activities", "Failed to load activities")).activities
    .map(toReviewActivity).filter((activity): activity is ReviewActivity => activity !== null);

export type VolunteerHour = { id: string; activity: string; hours: number | null; status: string; date: string };
export type VolunteerMember = { id: string; name: string; role: string; status: string; country: string; active: boolean; approvedHours: number; pending: number; hours: VolunteerHour[] };
export type VolunteerData = { cutoff: string; generatedAt: string; metrics: { totalVolunteers: number; activeVolunteers: number; approvedHours: number }; members: VolunteerMember[] };
export const loadVolunteerRecord = (id: string) => getJson<VolunteerRecord>(`/api/admin/volunteers/${id}`, "We couldn't load this volunteer's roles.");
export const loadVolunteers = () => getJson<VolunteerData>("/api/admin/volunteers", "Unable to load volunteer data.");

type Partner = { id: string; name: string };
type Center = Partner & { location: string; country: string };
export const loadActivityChoices = () => getJson<{ centers: Center[]; partners?: Partner[] }>("/api/admin/activities", "Unable to load eligible projects.");

let started = false;
/** Loads the other director pages while someone looks at the first one. One at a time, so Airtable isn't flooded. */
export async function prefetchDirectorPages(admin: boolean) {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (started || connection?.saveData) return;
  started = true;
  await prefetchResource("hours:Submitted", () => loadHours("Submitted"));
  await prefetchResource("applications:Submitted", () => loadApplications("Submitted"));
  await prefetchResource("activities", loadActivities);
  if (!admin) return;
  await prefetchResource("volunteers", loadVolunteers);
  await prefetchResource("create-activity", loadActivityChoices);
}
