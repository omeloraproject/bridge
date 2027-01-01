"use client";

import { useEffect, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button, DashboardHeader, DashboardPage } from "@omelora/sunrise";
import { SwitchView } from "@/components/SwitchView";
import { onSaved, takeChanged } from "@/lib/useCachedResource";
import { typography } from "@/styles/typography";

/** `pending` and `projects` are drawn on the server. */
export function DirectorHome({ name, hasVolunteerView, pending, projects }: { name: string; hasVolunteerView: boolean; pending: ReactNode; projects: ReactNode }) {
  const router = useRouter(), [refreshing, start] = useTransition();
  // The browser may still have Home from before the reviews you just finished.
  useEffect(() => { const check = () => { if (takeChanged()) router.refresh(); }; check(); return onSaved(check); }, [router]);
  const refresh = () => start(async () => {
    await Promise.all(["/api/refresh-applications-cache", "/api/refresh-hours-cache"].map((url) => fetch(url, { method: "POST" }))).catch(() => undefined);
    router.refresh();
  });
  return (
    <DashboardPage width="lg">
      <DashboardHeader title={`Welcome back, ${name}!`} actions={<div className="flex flex-wrap items-center justify-end gap-2">
        {hasVolunteerView ? <SwitchView to="volunteer" variant="outline" size="sm">Volunteer view</SwitchView> : null}
        <Button type="button" variant="outline" size="sm" className={typography.buttonSecondary} onClick={refresh} disabled={refreshing}>Refresh <RefreshCw className={`ml-1.5 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /></Button>
      </div>} />
      {pending}
      {projects}
    </DashboardPage>
  );
}
