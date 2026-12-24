import { RefreshCw } from "lucide-react";
import { Button, DashboardHeader, DashboardPage } from "@omelora/sunrise";
import { AppShell } from "@/components/AppShell";
import type { ClaimedActivity } from "@/lib/airtable";
import { typography } from "@/styles/typography";
import { ActivityList } from "./ActivityList";
import { QuickLinks } from "./QuickLinks";
import { LeaderSummary, VolunteerSummary } from "./SummaryCards";
import type { HoursSummary, PendingCounts } from "./types";

type DashboardViewProps = {
  firstName: string;
  leader: boolean;
  manages: boolean;
  loading: boolean;
  refreshing: boolean;
  pending: PendingCounts | null;
  summary: HoursSummary | null;
  activities: ClaimedActivity[];
  onRefresh: () => void;
};

export function DashboardView({ firstName, leader, manages, loading, refreshing, pending, summary, activities, onRefresh }: DashboardViewProps) {
  return (
    <AppShell>
      <DashboardPage>
        <DashboardHeader title={leader ? `Welcome back, ${firstName}!` : `Hello, ${firstName}!`} actions={
          <Button type="button" variant="outline" size="sm" className={typography.buttonSecondary} onClick={onRefresh} disabled={refreshing || loading}>
            Refresh <RefreshCw className={`ml-1.5 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
        } />
        {leader ? <LeaderSummary loading={loading} pending={pending} /> : <><VolunteerSummary loading={loading} summary={summary} activityCount={activities.length} /><ActivityList loading={loading} activities={activities} /></>}
        <QuickLinks leader={leader} manages={manages} />
      </DashboardPage>
    </AppShell>
  );
}
