import Link from "next/link";
import { SummaryCard, SummaryLines } from "@omelora/sunrise";
import { shortDate } from "@/lib/clubs/domain";
import { NO_ONE } from "@/lib/reviewAssignee";
import type { HoursSummary, PendingCounts } from "./types";

function Skeleton({ rows }: { rows: number }) {
  return <div className="space-y-2">{Array.from({ length: rows }, (_, index) => <div key={index} className="h-5 animate-pulse rounded-sm bg-muted" />)}</div>;
}

const count = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** What's waiting on this director, first on Home. Each number opens the page where it's done. */
export function LeaderSummary({ loading, pending, fundraising = null }: { loading: boolean; pending: PendingCounts | null; /** Only for staff, who have the Fundraising pages. */ fundraising?: number | null }) {
  const items = [
    { href: "/review-applications", title: "Review Applications", n: pending?.applications ?? 0, text: `${count(pending?.applications ?? 0, "application", "applications")} awaiting review` },
    { href: "/review-hours", title: "Review Hours", n: pending?.hours ?? 0, text: `hours ${count(pending?.hours ?? 0, "request", "requests")} awaiting approval` },
    { href: "/review-resources", title: "Review Resources", n: pending?.resources ?? 0, text: `${count(pending?.resources ?? 0, "resource", "resources")} awaiting review` },
    { href: "/review-activities?status=Submitted", title: "Review Activities", n: pending?.activities ?? 0, text: `${count(pending?.activities ?? 0, "activity", "activities")} awaiting approval` },
    ...(fundraising === null ? [] : [{ href: "/admin/clubs", title: "Fundraising to do", n: fundraising, text: `fundraising ${count(fundraising, "task", "tasks")} to do` }]),
  ];
  return (
    <div className="flex flex-col gap-6">
      <ul aria-label="Pending your review" aria-busy={loading} className={`grid gap-px overflow-hidden rounded-2xl border border-border bg-border ${items.length > 4 ? "sm:grid-cols-2 xl:grid-cols-5" : "sm:grid-cols-2 xl:grid-cols-4"}`}>
        {items.map((x) => <li key={x.href} className="bg-background"><Link href={x.href} className="flex h-full items-baseline gap-2 px-5 py-4 text-base hover:bg-muted">
          {loading || !pending ? <span className="h-6 w-48 animate-pulse rounded-sm bg-muted"><span className="sr-only">{x.title}</span></span> : <><strong className="text-xl font-semibold tabular-nums">{x.n}</strong><span className="text-muted-foreground">{x.text}</span></>}
        </Link></li>)}
      </ul>
      {pending?.waitingOn.length ? <WaitingOn rows={pending.waitingOn} /> : null}
    </div>
  );
}

/** Whose applications are waiting and since when, so the Executive Director can see where to help. */
function WaitingOn({ rows }: { rows: PendingCounts["waitingOn"] }) {
  return (
    <section aria-labelledby="waiting-on">
      <h2 id="waiting-on" className="text-base font-semibold">Applications by reviewer</h2>
      <ul className="mt-1 divide-y divide-border">
        {rows.map((r) => <li key={r.id}><Link href={`/review-applications?assigned=${r.id}`} className="grid grid-cols-[1fr_auto] gap-x-6 rounded-lg py-2.5 text-base hover:bg-muted sm:grid-cols-[14rem_8rem_1fr]">
          <span className="font-medium">{r.id === NO_ONE ? "No one assigned" : r.name}</span>
          <span className="tabular-nums">{r.count} waiting</span>
          <span className="col-span-2 text-muted-foreground sm:col-span-1">Oldest from {shortDate(r.oldest)}</span>
        </Link></li>)}
      </ul>
    </section>
  );
}

export function VolunteerSummary({ loading, summary, activityCount }: { loading: boolean; summary: HoursSummary | null; activityCount: number }) {
  return (
    <SummaryCard title="Your Activity">
      {loading || !summary ? <Skeleton rows={4} /> : <SummaryLines>
        <p><strong>{summary.approvedThisMonth}</strong> hours approved this month</p>
        <p><strong>{summary.pendingReview}</strong> submission{summary.pendingReview !== 1 ? "s" : ""} pending review</p>
        <p><strong>{summary.lifetimeTotal}</strong> lifetime hours approved</p>
        <p><strong>{activityCount}</strong> activit{activityCount === 1 ? "y" : "ies"} signed up</p>
      </SummaryLines>}
    </SummaryCard>
  );
}
