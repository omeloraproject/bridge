"use client";

import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, PageHeader, ReviewPage } from "@omelora/sunrise";
import { useToast } from "@/components/ToastProvider";
import { HoursDialog } from "@/components/reviews/hours/HoursDialog";
import { HoursTable } from "@/components/reviews/hours/HoursTable";
import { ReviewPager } from "@/components/reviews/shared/ReviewPager";
import { ReviewToolbar } from "@/components/reviews/shared/ReviewToolbar";
import type { ReviewDecision } from "@/components/ReviewConfirmPanel";
import type { HoursRequest } from "@/lib/airtable";
import { loadHours } from "@/lib/directorResources";
import { updateResource, useCachedResource, whileSaving } from "@/lib/useCachedResource";
import { useUrlState } from "@/lib/useUrlState";
import { defaultAwardHours } from "@/lib/workReview";

const PAGE_SIZE = 25;
const STATUS_OPTIONS = ["Submitted", "Approved", "Rejected", "All"].map(
  (value) => ({ value, label: value })
);

/** Show a request's new status in every list that's already loaded. */
function showHours(changed: HoursRequest) {
  for (const { value } of STATUS_OPTIONS) updateResource<HoursRequest[]>(`hours:${value}`, (rows) =>
    rows.some((row) => row.id === changed.id)
      ? rows.map((row) => (row.id === changed.id ? changed : row))
      : value === changed.status ? [changed, ...rows] : rows);
}

export default function ReviewHoursPage() {
  const { push: toast } = useToast();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useUrlState("status", "Submitted");
  const [page, setPage] = useUrlState("page", "1");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [hours, setHours] = useState("");
  const { data, loading, refreshing, refresh } = useCachedResource<HoursRequest[]>(
    `hours:${status}`,
    () => loadHours(status),
    {
      background: true,
      onError: (error) => toast(error instanceof Error ? error.message : "Failed to load hours", "error"),
    }
  );

  const rows = useMemo(() => data ?? [], [data]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      const searchable = [row.personName, row.activityName, row.description, row.linkedActivity?.name];
      return (
        (status === "All" || row.status === status) &&
        (!query || searchable.some((value) => value?.toLowerCase().includes(query)))
      );
    });
  }, [rows, search, status]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, Number(page) || 1), pageCount);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const selected = selectedId ? rows.find((row) => row.id === selectedId) ?? null : null;

  /** A different list starts from its first page. */
  const show = (change: (value: string) => void) => (value: string) => { change(value); setPage("1"); };

  const closeDialog = () => {
    setSelectedId(null);
    setDecision(null);
    setHours("");
  };

  const openDialog = (id: string, nextDecision?: ReviewDecision) => {
    const row = rows.find((item) => item.id === id);
    setSelectedId(id);
    setDecision(nextDecision ?? null);
    setHours(row ? defaultAwardHours(row) : "");
  };

  const handleRefresh = async () => {
    await fetch("/api/refresh-hours-cache", { method: "POST" }).catch(() => undefined);
    await refresh();
  };

  const confirmReview = (choice: string, note: string) => {
    if (!selected || !decision) return;
    const action = decision;
    const parsed = Number(hours);
    const awarded =
      action === "approve" && hours.trim() && Number.isFinite(parsed) && parsed >= 0
        ? parsed
        : undefined;
    const previous = selected;
    const nextStatus = action === "approve" ? "Approved" : "Rejected";

    showHours({ ...selected, status: nextStatus, hoursRequested: awarded ?? selected.hoursRequested, reviewNotes: [choice, note].filter(Boolean).join("\n\n") || null });
    closeDialog();

    void whileSaving(fetch("/api/hours/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, hoursId: selected.id, choice, note: note || undefined, hours: awarded }),
    }))
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Background update failed");
        toast(action === "approve" ? "Hours approved" : "Hours not approved");
      })
      .catch((error) => {
        showHours(previous);
        toast(error instanceof Error ? error.message : "Background update failed", "error");
      });
  };

  return (
    <ReviewPage>
      <PageHeader title="Review Hours" actions={
          <Button type="button" variant="outline" size="sm" onClick={() => void handleRefresh()} disabled={refreshing || loading}>
            Refresh <RefreshCw className={`ml-1.5 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
      } />
      <div>
        <ReviewToolbar options={STATUS_OPTIONS} value={status} onValueChange={show(setStatus)} search={search} onSearchChange={show(setSearch)} searchLabel="search-hours" />
        <HoursTable loading={loading} rows={pageRows} onOpen={openDialog} />
        {!loading && pageRows.length > 0 ? <ReviewPager page={safePage} pageCount={pageCount} onPageChange={(next) => setPage(String(next))} /> : null}
      </div>

      {selected ? (
        <HoursDialog row={selected} decision={decision} hours={hours} onHoursChange={setHours} onDecisionChange={setDecision} onConfirm={confirmReview} onClose={closeDialog} />
      ) : null}
    </ReviewPage>
  );
}
