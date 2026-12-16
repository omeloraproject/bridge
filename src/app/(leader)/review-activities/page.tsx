"use client";

import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button, PageHeader, ReviewPage, SegmentedControl, buttonClasses } from "@omelora/sunrise";
import { useToast } from "@/components/ToastProvider";
import { ActivitiesTable } from "@/components/reviews/activities/ActivitiesTable";
import { ActivityDialog } from "@/components/reviews/activities/ActivityDialog";
import { DiscordDialog } from "@/components/reviews/activities/DiscordDialog";
import { toReviewActivity } from "@/components/reviews/activities/activity";
import type { ReviewActivity } from "@/components/reviews/activities/types";
import type { Activity } from "@/lib/airtable";
import type { ReviewActivityStatus } from "@/lib/leader-types";
import { useCachedResource } from "@/lib/useCachedResource";

const TABS: ReviewActivityStatus[] = ["Submitted", "Active", "Closed"];

export default function ReviewActivitiesPage() {
  const { push: toast } = useToast();
  const [tab, setTab] = useState<ReviewActivityStatus>("Active");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [discordActivity, setDiscordActivity] = useState<ReviewActivity | null>(null);
  const { data, setData, loading, refreshing, refresh } =
    useCachedResource<ReviewActivity[]>(
      "activities",
      async () => {
        const response = await fetch("/api/activities");
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Failed to load activities");
        return (body.activities as Activity[]).reduce<ReviewActivity[]>((result, activity) => {
          const reviewActivity = toReviewActivity(activity);
          if (reviewActivity) result.push(reviewActivity);
          return result;
        }, []);
      },
      {
        onError: (error) =>
          toast(error instanceof Error ? error.message : "Failed to load activities", "error"),
      }
    );

  const activities = useMemo(() => data ?? [], [data]);
  const filtered = useMemo(() => activities.filter((activity) => activity.status === tab), [activities, tab]);
  const selected = selectedId ? activities.find((activity) => activity.id === selectedId) ?? null : null;

  const handleRefresh = async () => {
    await fetch("/api/refresh-activities-cache", { method: "POST" }).catch(() => undefined);
    await refresh();
  };

  const handleStatusChange = async (id: string, status: ReviewActivityStatus) => {
    const previous = activities.find((activity) => activity.id === id);
    setData((current) => current.map((activity) => (activity.id === id ? { ...activity, status } : activity)));
    setSelectedId(null);
    try {
      const response = await fetch("/api/activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activityId: id, status }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Failed to update activity");
      toast("Activity status updated");
    } catch (error) {
      if (previous) {
        setData((current) => current.map((activity) => (activity.id === id ? previous : activity)));
      }
      toast(error instanceof Error ? error.message : "Failed to update activity", "error");
    }
  };

  return (
    <ReviewPage>
      <PageHeader wrap title="Review Activities" actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/create-activity" className={buttonClasses({ size: "sm" })}>Create Activity</Link>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleRefresh()} disabled={refreshing || loading}>
            Refresh <RefreshCw className={`ml-1.5 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
        </div>
      } />
      <div>
        <SegmentedControl className="mb-5 sm:w-80" options={TABS.map((value) => ({ value, label: value }))} value={tab} onValueChange={(value) => setTab(value as ReviewActivityStatus)} />
        <ActivitiesTable loading={loading} rows={filtered} emptyStatus={tab} onOpen={setSelectedId} onStatusChange={(id, status) => void handleStatusChange(id, status)} />
      </div>

      {selected ? (
        <ActivityDialog activity={selected} onClose={() => setSelectedId(null)} onDiscord={() => setDiscordActivity(selected)} onStatusChange={(status) => void handleStatusChange(selected.id, status)} />
      ) : null}
      {discordActivity ? <DiscordDialog activity={discordActivity} onClose={() => setDiscordActivity(null)} /> : null}
    </ReviewPage>
  );
}
