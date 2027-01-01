"use client";

import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button, PageHeader, ReviewPage, SegmentedControl, buttonClasses } from "@omelora/sunrise";
import { useToast } from "@/components/ToastProvider";
import { ActivitiesTable } from "@/components/reviews/activities/ActivitiesTable";
import { ActivityDialog } from "@/components/reviews/activities/ActivityDialog";
import { DiscordDialog } from "@/components/reviews/activities/DiscordDialog";
import type { ReviewActivity } from "@/components/reviews/activities/types";
import type { ReviewActivityStatus } from "@/lib/leader-types";
import { loadActivities, loadActivityChoices } from "@/lib/directorResources";
import { useCachedResource, whileSaving } from "@/lib/useCachedResource";
import { useUrlState } from "@/lib/useUrlState";

const TABS: ReviewActivityStatus[] = ["Submitted", "Active", "Closed"];

export default function ReviewActivitiesPage() {
  const { push: toast } = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [discordActivity, setDiscordActivity] = useState<ReviewActivity | null>(null);
  const { data, setData, loading, refreshing, refresh } =
    useCachedResource<ReviewActivity[]>(
      "activities",
      loadActivities,
      {
        background: true,
        onError: (error) =>
          toast(error instanceof Error ? error.message : "Failed to load activities", "error"),
      }
    );

  const activities = useMemo(() => data ?? [], [data]);
  // Opens on the ones that need approval, when there are any. Approving the last one doesn't change the tab.
  const [first, setFirst] = useState<ReviewActivityStatus | null>(null);
  if (data && !first) setFirst(data.some((activity) => activity.status === "Submitted") ? "Submitted" : "Active");
  const [chosen, setTab] = useUrlState("status", ""), tab = TABS.find((value) => value === chosen) ?? first ?? "Active";
  const filtered = useMemo(() => activities.filter((activity) => activity.status === tab), [activities, tab]);
  const selected = selectedId ? activities.find((activity) => activity.id === selectedId) ?? null : null;

  // Names for what it's linked to. The window still opens without them.
  const { data: choices } = useCachedResource("create-activity", loadActivityChoices);
  const linked = (selected?.linkedIds ?? []).flatMap((id) => [...(choices?.centers ?? []), ...(choices?.partners ?? [])].find((x) => x.id === id)?.name ?? []).join(", ");

  const handleRefresh = async () => {
    await fetch("/api/refresh-activities-cache", { method: "POST" }).catch(() => undefined);
    await refresh();
  };

  const handleStatusChange = async (id: string, status: ReviewActivityStatus) => {
    const previous = activities.find((activity) => activity.id === id);
    setData((current) => current.map((activity) => (activity.id === id ? { ...activity, status } : activity)));
    setSelectedId(null);
    try {
      const response = await whileSaving(fetch("/api/activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activityId: id, status }),
      }));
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
        <SegmentedControl className="mb-5 sm:w-80" options={TABS.map((value) => ({ value, label: value }))} value={tab} onValueChange={(value) => setTab(value)} />
        <ActivitiesTable loading={loading} rows={filtered} emptyStatus={tab} onOpen={setSelectedId} onStatusChange={(id, status) => void handleStatusChange(id, status)} />
      </div>

      {selected ? (
        <ActivityDialog activity={selected} linked={linked} onClose={() => setSelectedId(null)} onDiscord={() => setDiscordActivity(selected)} onStatusChange={(status) => void handleStatusChange(selected.id, status)} />
      ) : null}
      {discordActivity ? <DiscordDialog activity={discordActivity} onClose={() => setDiscordActivity(null)} /> : null}
    </ReviewPage>
  );
}
