"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, PageHeader, ReviewPage, Select } from "@omelora/sunrise";
import { useToast } from "@/components/ToastProvider";
import type { ReviewDecision } from "@/components/ReviewConfirmPanel";
import { ApplicationDialog } from "@/components/reviews/applications/ApplicationDialog";
import { ApplicationsTable } from "@/components/reviews/applications/ApplicationsTable";
import { VolunteerDirector } from "@/components/reviews/applications/VolunteerDirector";
import { ReviewPager } from "@/components/reviews/shared/ReviewPager";
import { ReviewToolbar } from "@/components/reviews/shared/ReviewToolbar";
import type { Application } from "@/lib/airtable";
import { loadApplications, type ApplicationList } from "@/lib/directorResources";
import { NO_ONE } from "@/lib/reviewAssignee";
import { updateResource, useCachedResource, whileSaving } from "@/lib/useCachedResource";
import { useUrlState } from "@/lib/useUrlState";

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
  const [status, setStatus] = useUrlState("status", "Submitted");
  const [assignee, setAssignee] = useUrlState("assigned", "");
  const [page, setPage] = useUrlState("page", "1");
  const [assignTo, setAssignTo] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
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
      (more) => { if (here) setData((current) => (current.next === next ? { rows: join(current.rows, more.rows), next: more.next, directors: current.directors, volunteerDirectors: current.volunteerDirectors, assignees: more.assignees && { ...current.assignees, ...more.assignees } } : current)); },
      () => { if (here) setStoppedAt(next); }
    );
    return () => { here = false; };
  }, [next, status, setData]);

  // Only the Executive Director sees everyone's, so only they need to know whose each one is.
  const assignees = data?.assignees;
  const assignedTo = (application: Application) => application.assigneeIds.map((id) => assignees?.[id] ?? "Unknown director").join(", ") || "No one";

  /** Shows at once, and goes back if it couldn't be saved. */
  const assign = (list: Application[], personId: string) => {
    const several = list.length > 1 ? `${list.length} applications ` : "";
    const name = data?.directors?.find((d) => d.id === personId)?.name;
    if (name) for (const { value } of STATUS_OPTIONS) updateResource<ApplicationList>(`applications:${value}`, (list) => ({ ...list, assignees: { ...list.assignees, [personId]: name } }));
    for (const application of list) showApplication({ ...application, assigneeIds: personId ? [personId] : [] });
    setPicked([]);
    void whileSaving(fetch("/api/applications/assign", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ applicationIds: list.map((application) => application.id), personId }) }))
      .then(async (response) => {
        if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "We couldn't assign this application. Please try again.");
        toast(name ? `${several}${several ? "a" : "A"}ssigned to ${name}` : `${several}${several ? "n" : "N"}o longer assigned to anyone`);
      })
      .catch((error) => { for (const application of list) showApplication(application); toast(error instanceof Error ? error.message : "We couldn't assign this application. Please try again.", "error"); });
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const shown = applications.filter(
      (application) =>
        (status === "All" || application.status === status) &&
        (!assignees || !assignee || (assignee === NO_ONE ? !application.assigneeIds.length : application.assigneeIds.includes(assignee))) &&
        (!query || application.name.toLowerCase().includes(query) || application.email.toLowerCase().includes(query))
    );
    // The longest wait comes first.
    return status === "Submitted" ? shown.sort((a, b) => a.appliedOn.localeCompare(b.appliedOn)) : shown;
  }, [applications, search, status, assignees, assignee]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, Number(page) || 1), pageCount);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const selected = selectedId ? applications.find((application) => application.id === selectedId) ?? null : null;

  /** A different list starts from its first page, with nothing selected. */
  const show = <T,>(change: (value: T) => void) => (value: T) => { change(value); setPage("1"); setPicked([]); };
  // Only what's on screen can be selected, so nothing is assigned out of sight.
  const chosen = pageRows.filter((application) => picked.includes(application.id) && application.status === "Submitted");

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
    showApplication({ ...application, status: nextStatus, fields: { ...application.fields, "Review Notes": [choice, note].filter(Boolean).join("\n\n"), "Review Date": new Date().toISOString().slice(0, 10) } });
    closeDialog();

    void whileSaving(fetch("/api/applications/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Closing the page doesn't stop this request.
      keepalive: true,
      body: JSON.stringify({ action, applicationId: application.id, choice, note: note || undefined, replyText: responseText || undefined }),
    }))
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Background update failed");
        toast(action === "approve" ? "Application approved" : "Application rejected");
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
        {data?.volunteerDirectors ? <VolunteerDirector names={data.volunteerDirectors.map((d) => d.name)} onSaved={refresh} /> : null}
        <ReviewToolbar options={STATUS_OPTIONS} value={status} onValueChange={show(setStatus)} search={search} onSearchChange={show(setSearch)} searchLabel="search-applications" />
        {assignees ? <div className="mb-4 flex flex-wrap items-end gap-4"><div className="w-full sm:w-64"><Select label="Assigned to" id="assigned-to" value={assignee} onChange={(event) => show(setAssignee)(event.target.value)}>
          <option value="">Everyone</option>
          {Object.entries(assignees).sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          <option value={NO_ONE}>No one</option>
        </Select></div>
          {chosen.length && data?.directors?.length ? <div className="flex w-full items-end gap-3 sm:w-auto"><div className="min-w-0 flex-1 sm:w-64"><Select label={`Assign ${chosen.length} selected to`} id="assign-selected" value={assignTo} onChange={(event) => setAssignTo(event.target.value)}>
            <option value="" disabled>Select a director</option>
            {data.directors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            {data.volunteerDirectors?.length ? null : <option value={NO_ONE}>No one</option>}
          </Select></div><Button type="button" className="mb-0.5" disabled={!assignTo} onClick={() => { assign(chosen, assignTo === NO_ONE ? "" : assignTo); setAssignTo(""); }}>Assign</Button></div> : null}
        </div> : null}
        <ApplicationsTable loading={loading} rows={pageRows} showStatus={status === "All"} assignedTo={assignees && assignedTo} picked={data?.directors?.length ? picked : undefined} onPick={setPicked} onOpen={openDialog} />
        {next ? <p role="status" className="mt-3 text-sm text-muted-foreground">{stoppedAt === next ? "Some applications couldn't be loaded. Please refresh to try again." : `Loading older applications. ${applications.length} so far.`}</p> : null}
        {!loading && pageRows.length > 0 ? <ReviewPager page={safePage} pageCount={pageCount} onPageChange={(next) => { setPage(String(next)); setPicked([]); }} /> : null}
      </div>

      {selected ? (
        <ApplicationDialog application={selected} assignedTo={assignees && assignedTo(selected)} directors={data?.directors} keepsSomeone={!!data?.volunteerDirectors?.length} onAssign={(personId) => assign([selected], personId)} decision={decision} replyOpen={replyOpen} reply={reply} onDecisionChange={setDecision} onReplyOpenChange={setReplyOpen} onReplyChange={setReply} onConfirm={confirmReview} onClose={closeDialog} />
      ) : null}
    </ReviewPage>
  );
}
