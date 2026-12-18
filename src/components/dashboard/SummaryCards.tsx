import { Activity, ClipboardCheck } from "lucide-react";
import { SummaryCard, SummaryLines } from "@omelora/sunrise";
import type { HoursSummary, PendingCounts } from "./types";

function Skeleton({ rows }: { rows: number }) {
  return <div className="space-y-2">{Array.from({ length: rows }, (_, index) => <div key={index} className="h-5 animate-pulse rounded-sm bg-muted" />)}</div>;
}

export function LeaderSummary({ loading, pending }: { loading: boolean; pending: PendingCounts | null }) {
  return (
    <SummaryCard title="Pending Your Review" icon={<ClipboardCheck className="h-4 w-4" />} iconClassName="bg-primary">
      {loading || !pending ? <Skeleton rows={3} /> : <SummaryLines>
        <p><strong>{pending.applications}</strong> application{pending.applications !== 1 ? "s" : ""} awaiting review</p>
        <p><strong>{pending.hours}</strong> hour{pending.hours !== 1 ? "s" : ""} awaiting approval</p>
        <p><strong>{pending.activitiesInProgress}</strong> activit{pending.activitiesInProgress !== 1 ? "ies" : "y"} in progress</p>
      </SummaryLines>}
    </SummaryCard>
  );
}

export function VolunteerSummary({ loading, summary, activityCount }: { loading: boolean; summary: HoursSummary | null; activityCount: number }) {
  return (
    <SummaryCard title="Your Activity" icon={<Activity className="h-4 w-4" />} iconClassName="bg-green-500">
      {loading || !summary ? <Skeleton rows={4} /> : <SummaryLines>
        <p><strong>{summary.approvedThisMonth}</strong> hours approved this month</p>
        <p><strong>{summary.pendingReview}</strong> submission{summary.pendingReview !== 1 ? "s" : ""} pending review</p>
        <p><strong>{summary.lifetimeTotal}</strong> lifetime hours approved</p>
        <p><strong>{activityCount}</strong> activit{activityCount === 1 ? "y" : "ies"} signed up</p>
      </SummaryLines>}
    </SummaryCard>
  );
}
