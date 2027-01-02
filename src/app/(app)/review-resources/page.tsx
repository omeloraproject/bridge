import Form from "next/form";
import Link from "next/link";
import { Badge, Button, buttonClasses, DashboardHeader, DashboardPage, EmptyState, Input, Select } from "@omelora/sunrise";
import { Facts } from "@/components/clubs/Facts";
import { ResourceNav } from "@/components/work/review/ResourceNav";
import { OPPORTUNITIES, opportunityFor } from "@/lib/opportunities/catalog";
import { listWork, PAGE, SENT, SHOW, type Filters } from "@/lib/opportunities/review";
import { day, permissionOf, statusLabel, statusTone } from "@/lib/opportunities/status";
import { workflowOf } from "@/lib/opportunities/work";

export const dynamic = "force-dynamic";

const ROLES = OPPORTUNITIES.filter((o) => o.workflow !== "service"), ORGS = [...new Set(ROLES.map((o) => o.organization))].sort();
const daysSince = (d: Date | null) => (d ? Math.floor((Date.now() - d.getTime()) / 86_400_000) : 0);

export default async function ReviewResources({ searchParams }: { searchParams: Promise<Filters> }) {
  const f = await searchParams, { works, total, page, reviewers } = await listWork(f), show = f.sent ? "approved" : f.show || "waiting";
  const link = (next: Filters) => { const q = new URLSearchParams(Object.entries({ ...f, page: "", ...next }).filter((x): x is [string, string] => typeof x[1] === "string" && !!x[1])); return `/review-resources${q.size ? `?${q}` : ""}`; };
  const narrowed = !!(f.role || f.org || f.by || f.sent || f.find), pages = Math.ceil(total / PAGE);
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Review Resources" description="Decide whether each piece of work is ready to share. Service hours are a separate decision, and you can make both from the same page." />
      <ResourceNav here="review" />
      <nav aria-label="Status" className="flex flex-wrap gap-2 text-base font-medium">{SHOW.map(([key, label]) => <Link key={key} href={link({ show: key === "waiting" ? "" : key, sent: "" })} aria-current={key === show ? "page" : undefined} className={`flex min-h-10 items-center rounded-full border px-4 ${key === show ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted"}`}>{label}</Link>)}</nav>
      <Form action="/review-resources" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_auto] lg:items-end">
        {f.show ? <input type="hidden" name="show" value={f.show} /> : null}
        <Input key={`find-${f.find}`} name="find" type="search" label="Search" placeholder="Title or volunteer" defaultValue={f.find} />
        <Select key={`role-${f.role}`} name="role" label="Role" defaultValue={f.role}><option value="">All roles</option>{ROLES.map((o) => <option key={o.activityId} value={o.activityId}>{o.title}</option>)}</Select>
        <Select key={`org-${f.org}`} name="org" label="Organization" defaultValue={f.org}><option value="">All</option>{ORGS.map((o) => <option key={o}>{o}</option>)}</Select>
        <Select key={`by-${f.by}`} name="by" label="Reviewer" defaultValue={f.by}><option value="">Anyone</option><option value="none">No one yet</option>{reviewers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
        <Select key={`sent-${f.sent}`} name="sent" label="Distribution" defaultValue={f.sent}><option value="">Any</option>{SENT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        <Button type="submit" variant="outline">Filter</Button>
      </Form>

      {works.length ? <form className="flex flex-col gap-4">
        {/* With nothing ticked, the download follows the filters. */}
        {(["show", "role", "org", "by", "sent", "find"] as const).map((k) => (f[k] ? <input key={k} type="hidden" name={k} value={f[k]} /> : null))}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-base text-muted-foreground">{total} {total === 1 ? "submission" : "submissions"}{narrowed ? <> · <Link className="font-medium text-link" href={f.show ? `/review-resources?show=${f.show}` : "/review-resources"}>Clear filters</Link></> : null}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" variant="outline" formAction="/review-resources/ai">Prepare AI review</Button>
            <Button type="submit" size="sm" variant="outline" formAction="/review-resources/batches/new">Add to a batch</Button>
            <Button type="submit" size="sm" variant="outline" formAction="/api/review-resources/export">Download list</Button>
          </div>
        </div>
        <ul className="divide-y divide-border border-y border-border">{works.map((x) => {
          const label = statusLabel(x), w = workflowOf(x), permission = permissionOf(x, w.publishes), wait = daysSince(x.submittedAt), open = ["submitted", "in_review"].includes(x.status);
          return <li key={x.id} className="relative flex items-start gap-4 py-4 hover:bg-muted/50">
            <input type="checkbox" name="ids" value={x.id} aria-label={`Select ${x.title}`} className="relative z-10 mt-1 size-5 shrink-0 accent-[#0094ff]" />
            <div className="min-w-0 flex-1"><Link href={`/review-resources/${x.id}`} className="break-words text-base font-semibold after:absolute after:inset-0">{x.title}</Link>
              <p className="text-base text-muted-foreground"><Facts items={[x.personName, opportunityFor(x.activityId)?.title, open && wait >= 3 ? `Waiting ${wait} days` : `Sent ${day(x.submittedAt)}`, x.version > 1 ? `Version ${x.version}` : null, x.reviewerName && open ? `With ${x.reviewerName}` : null, x.status === "approved" && permission === "guardian" ? "Needs a guardian's permission" : x.status === "approved" && permission === "private" ? "Hours only" : null]} /></p></div>
            <Badge variant={statusTone(label)}>{label}</Badge>
          </li>;
        })}</ul>
      </form> : <EmptyState description={narrowed ? "Nothing matches these filters." : show === "waiting" ? "You're all caught up. New submissions will appear here." : "Nothing here yet."} action={narrowed ? <Link className={buttonClasses({ variant: "outline" })} href="/review-resources">Clear filters</Link> : undefined} />}
      {pages > 1 ? <nav aria-label="Pages" className="flex items-center justify-between text-base">{page > 1 ? <Link className="font-medium text-link" href={link({ page: String(page - 1) })}>Previous</Link> : <span />}<span className="text-muted-foreground">Page {page} of {pages}</span>{page < pages ? <Link className="font-medium text-link" href={link({ page: String(page + 1) })}>Next</Link> : <span />}</nav> : null}
    </DashboardPage>
  );
}
