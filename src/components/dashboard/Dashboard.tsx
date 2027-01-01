"use client";

import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { DashboardView } from "./DashboardView";
import type { DashboardData } from "./types";
import type { ClaimedActivity } from "@/lib/airtable";
import { useCachedResource } from "@/lib/useCachedResource";

async function readJson(response: Response) {
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Dashboard request failed");
  return body;
}

/** Volunteers' Home. Directors have their own. */
export function Dashboard({ children }: { children?: React.ReactNode }) {
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();
  const personId = session?.user?.personId || "";
  const { data, loading, refreshing, refresh } = useCachedResource<DashboardData>(
    "dashboard",
    async () => {
      if (!personId) return { hoursSummary: { approvedThisMonth: 0, pendingReview: 0, lifetimeTotal: 0 }, claimed: [] };
      const body = await readJson(await fetch("/api/dashboard"));
      return {
        hoursSummary: {
          approvedThisMonth: body.hoursSummary?.approvedThisMonth ?? 0,
          pendingReview: body.hoursSummary?.pendingReview ?? 0,
          lifetimeTotal: body.hoursSummary?.lifetimeTotal ?? 0,
        },
        claimed: (body.activities ?? []) as ClaimedActivity[],
      };
    },
    {
      enabled: sessionStatus !== "loading",
      background: true,
      onError: (error) => console.error("[dashboard]", error),
    }
  );

  // Volunteers' own changes clear the cache as they happen, so there's nothing to clear first.
  const handleRefresh = async () => {
    router.refresh();
    await refresh();
  };

  return (
    <DashboardView
      firstName={session?.user?.firstName || "there"}
      loading={loading}
      refreshing={refreshing}
      summary={data?.hoursSummary ?? null}
      activities={data?.claimed ?? []}
      onRefresh={() => void handleRefresh()}
    >{children}</DashboardView>
  );
}
