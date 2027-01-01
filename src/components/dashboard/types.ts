import type { ClaimedActivity } from "@/lib/airtable";

export type { PendingReviewCounts as PendingCounts } from "@/lib/airtable";

export type HoursSummary = {
  approvedThisMonth: number;
  pendingReview: number;
  lifetimeTotal: number;
};

export type DashboardData = {
  hoursSummary: HoursSummary | null;
  claimed: ClaimedActivity[];
};
