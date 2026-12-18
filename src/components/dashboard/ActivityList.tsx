import Link from "next/link";
import type { ClaimedActivity } from "@/lib/airtable";
import { SectionCard, SectionLabel } from "@omelora/sunrise";
import { textColor, typography } from "@/styles/typography";

export function ActivityList({ loading, activities }: { loading: boolean; activities: ClaimedActivity[] }) {
  const inProgress = activities.filter((activity) => activity.completionState === "In progress");
  return (
    <SectionCard>
      <div className="mb-3">
        <SectionLabel>My Activities</SectionLabel>
      </div>
      {loading ? <div className="space-y-2"><div className="h-16 animate-pulse rounded-sm bg-muted" /><div className="h-16 animate-pulse rounded-sm bg-muted" /></div> : inProgress.length === 0 ? (
        <p className={`${typography.bodySmall} ${textColor.secondary}`}>You have no activities in progress right now.</p>
      ) : (
        <div className="space-y-2">{inProgress.map((item) => (
          <div key={item.id} className="flex flex-col gap-3 rounded-lg border border-border px-4 py-3 transition-colors hover:border-input hover:bg-muted sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className={`${typography.cardTitle} ${textColor.primary}`}>{item.activity?.name || "Activity details unavailable"}</p>
              <p className={`mt-1 ${typography.metadata} ${textColor.secondary}`}>{item.completionState}{item.activity?.track ? ` · ${item.activity.track}` : ""}{item.activity?.hoursValue ? ` · ${item.activity.hoursValue} hrs` : ""}</p>
            </div>
            <Link href={`/activities/${encodeURIComponent(item.id)}`} className={`inline-flex h-9 shrink-0 items-center justify-center rounded-md px-4 ${typography.button} ${typography.buttonPrimary}`}>Continue</Link>
          </div>
        ))}</div>
      )}
    </SectionCard>
  );
}
