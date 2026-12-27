"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, PageHeader, ReviewPage } from "@omelora/sunrise";
import { useToast } from "@/components/ToastProvider";
import type { ReviewDecision } from "@/components/ReviewConfirmPanel";
import { ApplicationDialog } from "@/components/reviews/applications/ApplicationDialog";
import { ApplicationsTable } from "@/components/reviews/applications/ApplicationsTable";
import { ReviewPager } from "@/components/reviews/shared/ReviewPager";
import { ReviewToolbar } from "@/components/reviews/shared/ReviewToolbar";
import type { Application } from "@/lib/airtable";
import { loadApplications, type ApplicationList } from "@/lib/directorResources";
import { updateResource, useCachedResource, whileSaving } from "@/lib/useCachedResource";

const PAGE_SIZE = 25;
const STATUS_OPTIONS = ["Submitted", "Accepted", "Rejected", "All"].map(
  (value) => ({ value, label: value })
);

/** One just decided may already be in the list. */
function join(rows: Application[], more: Application[]) {
  const known = new Set(rows.map((row) => row.id));
  return [...rows, ...more.filter((row) => !known.has(row.id))];
}

/** Show an application's new status in every list that's already loaded. */
function showApplication(changed: Application) {
  for (const { value } of STATUS_OPTIONS) updateResource<ApplicationList>(`applications:${value}`, (list) => ({
    ...list,
    rows: list.rows.some((row) => row.id === changed.id)
      ? list.rows.map((row) => (row.id === changed.id ? changed : row))
      : value === changed.status ? [changed, ...list.rows] : list.rows,
  }));
}

export default function ReviewApplicationsPage() {
  const { push: toast } = useToast();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("Submitted");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [replyOpen, setReplyOpen] = useState(false);
  const [reply, setReply] = useState("");
  const { data, setData, loading, refreshing, refresh } = useCachedResource<ApplicationList>(
    `applications:${status}`,
    () => loadApplications(status),
    {
      // Past applications arrive in pages, so checking again would start them over.
      background: status === "Submitted",
      onError: (error) => toast(error instanceof Error ? error.message : "Failed to load applications", "error"),
    }
  );
  const applications = useMemo(() => data?.rows ?? [], [data]);

  // The first 100 show at once. The rest follow while the list is open.
  const next = data?.next ?? null;
  const [stoppedAt, setStoppedAt] = useState<string | null>(null);
  useEffect(() => {
    if (!next) return;
    let here = true;
    loadApplications(status, next).then(
      (more) => { if (here) setData((current) => (current.next === next ? { rows: join(current.rows, more.rows), next: more.next } : current)); },
      () => { if (here) setStoppedAt(next); }
    );
    return () => { here = false; };
  }, [next, status, setData]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return applications.filter(
      (application) =>
        (status === "All" || application.status === status) &&
        (!query || application.name.toLowerCase().includes(query) || application.email.toLowerCase().includes(query))
    );
  }, [applications, search, status]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const selected = selectedId ? applications.find((application) => application.id === selectedId) ?? null : null;

  useEffect(() => setPage(1), [search, status]);

  const closeDialog = () => {
    setSelectedId(null);
    setDecision(null);
    setReplyOpen(false);
    setReply("");
  };

  const openDialog = (id: string, nextDecision?: ReviewDecision) => {
    setSelectedId(id);
    setDecision(nextDecision ?? null);
    setReplyOpen(false);
    setReply("");
  };

  const handleRefresh = async () => {
    await fetch("/api/refresh-applications-cache", { method: "POST" }).catch(() => undefined);
    await refresh();
  };

  const confirmReview = (choice: string, note: string) => {
    if (!selected || !decision) return;
    const application = selected;
    const action = decision;
    const responseText = application.comments ? reply.trim() : "";
    const nextStatus = action === "approve" ? "Accepted" : "Rejected";
    showApplication({ ...application, status: nextStatus });
    closeDialog();

    const post = (phase: "status" | "followup") =>
      fetch("/api/applications/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          applicationId: application.id,
          choice,
          note: note || undefined,
          replyText: responseText || undefined,
          phase,
        }),
      });

    void whileSaving(post("status"))
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Background update failed");
        toast(action === "approve" ? "Application approved" : "Application rejected");
        void post("followup").catch((error) => console.error("[review-applications] follow-up failed:", error));
      })
      .catch((error) => {
        showApplication(application);
        toast(error instanceof Error ? error.message : "Background update failed", "error");
      });
  };

  return (
    <ReviewPage>
      <PageHeader title="Review Applications" actions={
          <Button type="button" variant="outline" size="sm" onClick={() => void handleRefresh()} disabled={refreshing || loading}>
            Refresh <RefreshCw className={`ml-1.5 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
      } />
      <div>
        <ReviewToolbar options={STATUS_OPTIONS} value={status} onValueChange={setStatus} search={search} onSearchChange={setSearch} searchLabel="search-applications" />
        <ApplicationsTable loading={loading} rows={pageRows} onOpen={openDialog} />
        {next ? <p role="status" className="mt-3 text-sm text-muted-foreground">{stoppedAt === next ? "Some applications didn't load. Refresh to try again." : `Loading older applications. ${applications.length} so far.`}</p> : null}
        {!loading && pageRows.length > 0 ? <ReviewPager page={safePage} pageCount={pageCount} onPageChange={setPage} /> : null}
      </div>

      {selected ? (
        <ApplicationDialog application={selected} decision={decision} replyOpen={replyOpen} reply={reply} onDecisionChange={setDecision} onReplyOpenChange={setReplyOpen} onReplyChange={setReply} onConfirm={confirmReview} onClose={closeDialog} />
      ) : null}
    </ReviewPage>
  );
}
