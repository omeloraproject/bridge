"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Button, buttonClasses, DashboardHeader, DashboardPage, Notice, SectionTitle } from "@omelora/sunrise";
import { ActivityRows } from "@/components/activity/ActivityRows";
import { CLAIM_ACTIVITIES_URL } from "@/data/session";
import type { ClaimedActivity } from "@/lib/airtable";
import { useCachedResource } from "@/lib/useCachedResource";

export default function ActivitiesPage() {
  const { status } = useSession(), [failed, setFailed] = useState(false);
  const { data, refreshing, refresh } = useCachedResource<ClaimedActivity[]>(
    "my-activities",
    async () => {
      const res = await fetch("/api/person-activities"), body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to load activities");
      return (body.activities ?? []) as ClaimedActivity[];
    },
    { enabled: status === "authenticated", background: true, onError: () => setFailed(true), onSuccess: () => setFailed(false) }
  );
  const current = data?.filter((c) => c.completionState !== "Completed") ?? [], completed = data?.filter((c) => c.completionState === "Completed") ?? [];

  return (
    <DashboardPage width="lg">
      <DashboardHeader title="My Activities" description="Open an activity to continue it or submit your work." actions={<a href={CLAIM_ACTIVITIES_URL} target="_blank" rel="noopener noreferrer" className={buttonClasses({})}>Browse activities</a>} />
      {data ? <>
        <section className="flex flex-col gap-3"><SectionTitle>In progress</SectionTitle>
          {current.length ? <ActivityRows claims={current} /> : <p className="text-base text-muted-foreground">{completed.length ? "You're all caught up." : "You haven't signed up for any activities yet. Browse the board to find one that interests you."}</p>}</section>
        {completed.length ? <section className="flex flex-col gap-3"><SectionTitle>Completed</SectionTitle><ActivityRows claims={completed} /></section> : null}
      </> : failed ? <div className="flex flex-col items-start gap-4"><Notice tone="error">We couldn&apos;t load your activities.</Notice><Button variant="outline" onClick={() => void refresh()} disabled={refreshing}>{refreshing ? "Loading…" : "Try again"}</Button></div>
        : <div role="status" aria-label="Loading your activities" className="flex animate-pulse flex-col gap-3"><div className="h-7 w-32 rounded-md bg-muted" />{[1, 2, 3].map((n) => <div key={n} className="h-16 rounded-xl bg-muted" />)}</div>}
    </DashboardPage>
  );
}
