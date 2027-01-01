import Link from "next/link";
import { Badge, buttonClasses, Row, Rows, SectionCard, SectionLabel, textLink } from "@omelora/sunrise";
import { Facts } from "@/components/clubs/Facts";
import { opportunityFor } from "@/lib/opportunities/catalog";
import { COUNTS, type CountKey } from "@/lib/opportunities/schema";
import { day, statusLabel, statusTone } from "@/lib/opportunities/status";
import { dataOf, me, workflowOf } from "@/lib/opportunities/work";
import { prisma } from "@/lib/prisma";

/** On a volunteer's Home: what to pick up again, what they've made and where it can be read. Nothing for people without an ongoing role. */
export async function MyWork() {
  const person = await me();
  if (!person) return null;
  const works = await prisma.work.findMany({ where: { personId: person.id }, orderBy: { updatedAt: "desc" }, take: 300, include: { deliveries: true } });
  if (!works.length) return null;
  const href = (w: (typeof works)[number]) => `/activities/${encodeURIComponent(w.claimId)}/work/${w.id}`, resume = [...works.filter((w) => w.status === "changes"), ...works.filter((w) => w.status === "draft")].slice(0, 3);
  const approved = works.filter((w) => w.status === "approved"), totals = new Map<CountKey, number>(), last = works.find((w) => w.status !== "draft"), role = last && opportunityFor(last.activityId);
  for (const w of approved) for (const [k, n] of Object.entries(workflowOf(w).counts(dataOf(w.data)))) if (n) totals.set(k as CountKey, (totals.get(k as CountKey) ?? 0) + n);
  const out = approved.flatMap((w) => w.deliveries.filter((d) => d.publishedAt).slice(0, 1).map((d) => ({ w, d }))).slice(0, 5);
  return <SectionCard>
    <div className="mb-3"><SectionLabel>Your contributions</SectionLabel></div>
    <div className="flex flex-col gap-5">
      {resume.length ? <Rows>{resume.map((w) => { const label = statusLabel(w); return <Row key={w.id} link={Link} href={href(w)} title={w.title || `Untitled ${workflowOf(w).noun}`} text={opportunityFor(w.activityId)?.title} side={<Badge variant={statusTone(label)}>{label}</Badge>} />; })}</Rows>
        : role && last ? <div className="flex flex-wrap items-center justify-between gap-4"><p className="text-base">Ready for another {workflowOf(last).noun}?</p><Link className={buttonClasses({ size: "sm" })} href={`/activities/${encodeURIComponent(last.claimId)}#start`}>Continue as a {role.title}</Link></div> : null}
      {totals.size ? <dl className="flex flex-wrap gap-x-10 gap-y-4">{[...totals].map(([k, n]) => <div key={k} className="flex flex-col-reverse"><dt className="text-base text-muted-foreground">{COUNTS[k]}</dt><dd className="text-2xl font-semibold tabular-nums">{n.toLocaleString("en-US")}</dd></div>)}</dl> : null}
      {out.length ? <div><h3 className="text-base font-semibold">Published</h3><ul className="mt-1 flex flex-col divide-y divide-border text-base">{out.map(({ w, d }) => <li key={w.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2.5"><div className="min-w-0"><Link className="break-words font-medium hover:underline" href={href(w)}>{w.title}</Link><p className="text-muted-foreground"><Facts items={[d.organization, day(d.publishedAt)]} /></p></div>{d.url ? <a className={textLink} href={d.url} target="_blank" rel="noopener noreferrer" aria-label={`See ${w.title} online`}>See it online</a> : null}</li>)}</ul></div> : null}
    </div>
  </SectionCard>;
}
