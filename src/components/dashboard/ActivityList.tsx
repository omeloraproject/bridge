import { ActivityRows } from "@/components/activity/ActivityRows";
import type { ClaimedActivity } from "@/lib/airtable";
import { SectionCard, SectionLabel } from "@omelora/sunrise";
import { textColor, typography } from "@/styles/typography";

export function ActivityList({ loading, activities }: { loading: boolean; activities: ClaimedActivity[] }) {
  const inProgress = activities.filter((activity) => activity.status !== "Cancelled" &&
    activity.activity?.status?.trim().toLowerCase() !== "closed" &&
    (activity.completionState === "In progress" ||
      (activity.activity && !activity.activity.endDate &&
        activity.activity.status?.toLowerCase() !== "closed")));
  return (
    <SectionCard>
      <div className="mb-3">
        <SectionLabel>My Activities</SectionLabel>
      </div>
      {loading ? <div className="space-y-2"><div className="h-16 animate-pulse rounded-sm bg-muted" /><div className="h-16 animate-pulse rounded-sm bg-muted" /></div> : inProgress.length === 0 ? (
        <p className={`${typography.bodySmall} ${textColor.secondary}`}>You don&apos;t have any activities in progress.</p>
      ) : (
        <ActivityRows claims={inProgress} />
      )}
    </SectionCard>
  );
}
