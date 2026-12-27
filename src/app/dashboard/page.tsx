"use client";

import { useSession } from "next-auth/react";
import { DashboardView } from "@/components/dashboard/DashboardView";
import type { DashboardData } from "@/components/dashboard/types";
import { isLeaderRole } from "@/lib/roles";
import type { ClaimedActivity } from "@/lib/airtable";
import { useCachedResource } from "@/lib/useCachedResource";

async function readJson(response: Response) {
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Dashboard request failed");
  return body;
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const firstName = session?.user?.firstName || "there";
  const { data, loading, refreshing, refresh } = useCachedResource<DashboardData>(
    "dashboard",
    // The server knows who is asking, so this doesn't wait for the session to load first.
    async () => {
      const body = await readJson(await fetch("/api/dashboard"));
      return body.leader
        ? { leader: true, pending: body.pending, hoursSummary: null, claimed: [] }
        : { leader: false, pending: null, hoursSummary: body.hoursSummary, claimed: (body.activities ?? []) as ClaimedActivity[] };
    },
    { background: true, onError: (error) => console.error("[dashboard]", error) }
  );
  const leader = data?.leader ?? isLeaderRole(session?.user?.role);

  const handleRefresh = async () => {
    // Volunteers' own changes clear the cache as they happen; only directors force a reload.
    const endpoints = leader
      ? ["/api/refresh-applications-cache", "/api/refresh-hours-cache"]
      : [];
    await Promise.all(endpoints.map((endpoint) => fetch(endpoint, { method: "POST" }))).catch(() => undefined);
    await refresh();
  };

  return (
    <DashboardView
      firstName={firstName}
      leader={leader}
      loading={loading}
      refreshing={refreshing}
      pending={data?.pending ?? null}
      summary={data?.hoursSummary ?? null}
      activities={data?.claimed ?? []}
      onRefresh={() => void handleRefresh()}
    />
  );
}
