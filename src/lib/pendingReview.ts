import { getApplications } from "@/lib/applicationsCache";
import { fetchAllActivities } from "@/lib/airtable/activities";
import { fetchWaitingHoursBasics } from "@/lib/airtable/hours";
import { volunteerDirectorsOrNone, withDirector } from "@/lib/volunteerDirector";
import { waitingCount } from "@/lib/opportunities/review";
import { peopleNames } from "@/lib/recentPerson";
import type { PendingReviewCounts } from "@/lib/airtable";
import { canReviewApplication, canReviewHoursAssignment, NO_ONE, type ReviewerIdentity } from "@/lib/reviewAssignee";

/**
 * Director home "Pending Your Review" counts. Everything loads at the same time, including who is asking.
 * Applications count when they're assigned to this director, or all of them for the Executive Director. Hours also count when nobody is assigned.
 */
export async function getPendingReviewCounts(who: Promise<ReviewerIdentity | null>): Promise<PendingReviewCounts | null> {
  const [reviewer, inbox, hours, activities, volunteers, resources] = await Promise.all([
    who, getApplications("Submitted"), fetchWaitingHoursBasics(), fetchAllActivities(), volunteerDirectorsOrNone(),
    // Counts people can do without if the database is slow. The other numbers still load.
    waitingCount().catch((e) => { console.error("[pending] resources", e); return 0; }),
  ]);
  if (!reviewer) return null;
  const applications = withDirector(inbox, volunteers);
  const waiting = new Map<string, { count: number; oldest: string }>();
  if (reviewer.seesAll) for (const app of applications) for (const id of app.assigneeIds.length ? app.assigneeIds : [NO_ONE]) {
    const last = waiting.get(id);
    waiting.set(id, { count: (last?.count ?? 0) + 1, oldest: last && last.oldest < app.appliedOn ? last.oldest : app.appliedOn });
  }
  const names = await peopleNames([...waiting.keys()].filter((id) => id !== NO_ONE));
  return {
    applications: applications.filter((app) => canReviewApplication(app.assigneeIds, reviewer)).length,
    unassigned: reviewer.seesAll ? applications.filter((app) => !app.assigneeIds.length).length : 0,
    waitingOn: [...waiting].map(([id, w]) => ({ id, name: id === NO_ONE ? "No one" : names[id], ...w })).sort((a, b) => a.oldest.localeCompare(b.oldest)),
    resources,
    activities: activities.filter((activity) => activity.status === "Submitted").length,
    hours: hours.filter((row) => canReviewHoursAssignment(row.assigneeIds, reviewer)).length,
  };
}
