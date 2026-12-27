import { getApplications } from "@/lib/applicationsCache";
import { getAllActivities } from "@/lib/activitiesCache";
import { fetchWaitingHoursBasics } from "@/lib/airtable/hours";
import type { PendingReviewCounts } from "@/lib/airtable";
import { isAssignedToReviewer, canReviewHoursAssignment, type ReviewerIdentity } from "@/lib/reviewAssignee";

/**
 * Director home "Pending Your Review" counts. Everything loads at the same time, including who is asking.
 * Applications count when they're assigned to this director. Hours also count when nobody is assigned.
 */
export async function getPendingReviewCounts(who: Promise<ReviewerIdentity | null>): Promise<PendingReviewCounts | null> {
  const [reviewer, applications, hours, activities] = await Promise.all([
    who, getApplications("Submitted"), fetchWaitingHoursBasics(), getAllActivities(),
  ]);
  if (!reviewer) return null;
  return {
    applications: applications.filter((app) => isAssignedToReviewer(app.assigneeIds, reviewer)).length,
    hours: hours.filter((row) => canReviewHoursAssignment(row.assigneeIds, reviewer)).length,
    // Activities aren't assigned to anyone, so this counts all of them.
    activitiesInProgress: activities.filter((activity) => activity.status === "Active").length,
  };
}
