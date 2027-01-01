import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { fetchAllActivities, fetchClaimedActivitiesForPerson } from "@/lib/airtable";
import { getRecord } from "@/lib/airtable/client";
import { isPastDue } from "@/lib/activityDates";
import { isPartnership } from "@/lib/partnerProgress";
import { opportunityBySlug, opportunityFor } from "@/lib/opportunities/catalog";
import { StartActivity } from "./StartActivity";

export const dynamic = "force-dynamic";

/**
 * Landing page for "Continue in Bridge" on omelora.org/activities.
 * Already signed up: go straight to the activity workspace and its forms.
 * Not yet: confirm with one click, then go to the same workspace.
 */
export default async function StartPage({ params }: { params: Promise<{ activityId: string }> }) {
  const { activityId: asked } = await params;
  // Ongoing roles have a short address too, such as /start/live-chat-tutor.
  const role = opportunityBySlug(asked) ?? opportunityFor(asked), activityId = role?.activityId ?? asked;
  const session = await auth();
  const personId = session?.user?.personId;
  const here = `/start/${role?.slug ?? activityId}`;
  // Club leaders are signed in, but only have a volunteer account once they ask for one.
  if (!personId && session?.user) redirect(`/register?next=${encodeURIComponent(here)}`);
  if (!personId) redirect(`/signin?callbackUrl=${encodeURIComponent(here)}`);

  const [claimed, activities] = await Promise.all([
    fetchClaimedActivitiesForPerson(personId),
    fetchAllActivities(),
  ]);
  const existing = claimed.find((claim) => claim.activityId === activityId && claim.status !== "Cancelled");
  if (existing) redirect(`/activities/${encodeURIComponent(existing.id)}`);

  const activity = activities.find((item) => item.id === activityId);
  // A partner picks and trains its own volunteers, so say who that is before someone signs up.
  const partnerId = activity && isPartnership(activity.fields) ? activity.fields["Linked Partnerships"]?.[0] : undefined;
  const partner = partnerId ? (await getRecord<{ Name?: string }>("Partnerships", partnerId).catch(() => null))?.fields.Name?.trim() : undefined;
  return (
    <StartActivity
      activityId={activityId}
      role={role ? { title: role.title, organization: role.organization, summary: role.summary, time: role.announcement.time, training: role.workflow === "service", website: role.links[0].href } : null}
      activity={activity ? { name: activity.name, description: activity.description, hours: activity.hoursValue, variableHours: activity.completionWorkflow === "Service evidence", status: activity.status, pastDue: isPastDue(activity.endDate), partnerRun: isPartnership(activity.fields), partner: partner ?? null } : null}
    />
  );
}
