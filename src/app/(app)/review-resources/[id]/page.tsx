import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, buttonClasses, Checkbox, DashboardHeader, DashboardPage, Input, Notice, SectionTitle, Select, Textarea, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { Facts } from "@/components/clubs/Facts";
import { Back } from "@/components/work/Back";
import { HoursDecision } from "@/components/work/review/HoursDecision";
import { WorkView } from "@/components/work/WorkView";
import { fetchHoursRequestById } from "@/lib/airtable/hours";
import { RATINGS, RECOMMENDATIONS, RESULTS, type Suggestion } from "@/lib/opportunities/ai";
import { opportunityFor } from "@/lib/opportunities/catalog";
import { changesBetween } from "@/lib/opportunities/compare";
import { blockedFrom, STAGES } from "@/lib/opportunities/review";
import { present, sectionsOf, unusualHours } from "@/lib/opportunities/schema";
import { COLLECTIONS, day, licenseOf, PERMISSION_LABEL, permissionOf, statusLabel, statusTone } from "@/lib/opportunities/status";
import { dataOf, workflowOf } from "@/lib/opportunities/work";
import { prisma } from "@/lib/prisma";
import { assignTo, dropDelivery, saveCollection, saveDecision, saveDelivery, saveNote } from "../actions";

export const dynamic = "force-dynamic";

const SAID: Record<string, string> = { started: "started it", submitted: "submitted it", in_review: "started reviewing", changes: "asked for changes", approved: "approved it", rejected: "didn't accept it", reopened: "reopened it for changes", permission: "gave permission to publish", note: "wrote a note", duplicate: "found a possible copy", delivered: "recorded sending it to", published: "recorded its publication by", accepted: "recorded its acceptance by", declined: "recorded a no from", resolved: "recorded a fix by", undelivered: "removed the record for", ai: "saved AI suggestions", exported: "downloaded it in the batch" };
const WITH_ORG = ["delivered", "published", "accepted", "declined", "resolved", "undelivered", "exported"];

export default async function ReviewOne({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string }> }) {
  const { id } = await params, asked = Number((await searchParams).version) || null;
  const work = await prisma.work.findFirst({ where: { id, version: { gt: 0 } }, include: { versions: { orderBy: { version: "desc" } }, files: { select: { id: true, name: true, type: true } }, events: { orderBy: { at: "desc" } }, deliveries: { orderBy: { createdAt: "asc" } } } });
  if (!work || workflowOf(work).kind !== "resource") notFound();
  const w = workflowOf(work), role = opportunityFor(work.activityId), version = work.versions.find((v) => v.version === asked) ?? work.versions[0], latest = version.version === work.version, earlier = work.versions.find((v) => v.version === version.version - 1);
  const data = dataOf(version.data), files = Object.fromEntries(work.files.map((f) => [f.id, { name: f.name, type: f.type, href: `/api/work/${id}/files/${f.id}` }]));
  const hours = work.hoursId ? await fetchHoursRequestById(work.hoursId).catch(() => null) : null;
  const label = statusLabel(work), permission = permissionOf(work, w.publishes), blocked = blockedFrom(work), changed = earlier ? changesBetween(w, dataOf(earlier.data), data) : [];
  const open = ["submitted", "in_review"].includes(work.status), copies = work.events.filter((e) => e.kind === "duplicate" && e.version === work.version).flatMap((e) => (e.data as { works?: string[] } | null)?.works ?? []);
  const suggestion = work.events.find((e) => e.kind === "ai" && e.version === work.version)?.data as Partial<Suggestion> | undefined;
  const teacher = sectionsOf(w).some((s) => s.audience === "teacher" || s.fields.some((f) => f.of?.some((x) => x.audience === "teacher"))), today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  return (
    <DashboardPage width="lg">
      <Back href="/review-resources">Review Resources</Back>
      <DashboardHeader title={work.title} description={<span className="flex flex-wrap items-center gap-3"><Badge variant={statusTone(label)}>{label}</Badge><Facts items={[work.personName, role?.title, `Version ${work.version}, sent ${day(work.submittedAt)}`, work.reviewerName ? `With ${work.reviewerName}` : null]} /></span>} />
      {latest ? null : <Notice tone="warning">You&apos;re reading version {version.version}. <Link className={textLink} href={`/review-resources/${id}`}>Go to the latest version</Link></Notice>}
      {copies.length ? <Notice tone="warning">Another volunteer has sent in the same file or the same text. Compare {copies.map((c, i) => <span key={c}>{i ? ", " : ""}<Link className={textLink} href={`/review-resources/${c}`}>submission {i + 1}</Link></span>)} before you decide.</Notice> : null}

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-10">
          <div className="flex flex-wrap gap-3">
            {present(w, data, ["student"]).length ? <a className={buttonClasses({ size: "sm", variant: "outline" })} href={`/api/work/${id}/pdf?for=student&version=${version.version}`} target="_blank" rel="noopener noreferrer">Student copy</a> : null}
            {teacher ? <a className={buttonClasses({ size: "sm", variant: "outline" })} href={`/api/work/${id}/pdf?for=teacher&version=${version.version}`} target="_blank" rel="noopener noreferrer">Teacher copy</a> : null}
            {latest ? <Link className={buttonClasses({ size: "sm", variant: "outline" })} href={`/review-resources/ai?ids=${id}`}>Prepare AI review</Link> : null}
          </div>
          {changed.length ? <details className="rounded-2xl border border-border p-5" open={open}><summary className="cursor-pointer text-base font-semibold">{changed.length} {changed.length === 1 ? "answer" : "answers"} changed since version {earlier!.version}</summary>
            <dl className="mt-4 flex flex-col gap-4 text-base">{changed.map((c) => <div key={c.label}><dt className="text-sm font-medium text-muted-foreground">{c.label}</dt><dd className="mt-1 grid gap-2 whitespace-pre-line break-words sm:grid-cols-2"><span><span className="sr-only">Before: </span><del className="text-muted-foreground">{c.before || "Nothing"}</del></span><span><span className="sr-only">Now: </span><ins className="no-underline">{c.after || "Removed"}</ins></span></dd></div>)}</dl></details> : null}
          <WorkView sections={present(w, data)} files={files} />
          {work.versions.length > 1 ? <section className="flex flex-col gap-2"><SectionTitle>Versions</SectionTitle><ul className="flex flex-col gap-1 text-base">{work.versions.map((v) => <li key={v.version}>{v.version === version.version ? <strong className="font-semibold">Version {v.version}</strong> : <Link className={textLink} href={`/review-resources/${id}?version=${v.version}`}>Version {v.version}</Link>}<span className="text-muted-foreground">, sent {day(v.submittedAt)}{work.approvedVersion === v.version ? ", approved" : ""}</span></li>)}</ul></section> : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-8">
          <section className="flex flex-col gap-4 rounded-2xl border border-border p-5" aria-labelledby="decision">
            <h2 id="decision" className="text-lg font-semibold">Is this ready to share?</h2>
            {open && !work.reviewerId ? <ActionForm action={assignTo.bind(null, id, true)}><SubmitButton size="sm" variant="outline" className="self-start" pending="Saving…">I&apos;ll review this</SubmitButton></ActionForm> : null}
            <details className="text-base"><summary className="cursor-pointer font-medium text-link">What to look for</summary><ul className="mt-2 flex list-disc flex-col gap-2 pl-5 text-muted-foreground">{w.criteria.map((c) => <li key={c.key}><strong className="font-semibold text-foreground">{c.label}.</strong> {c.text}</li>)}</ul></details>
            {suggestion ? <details className="rounded-xl bg-muted p-4 text-base"><summary className="cursor-pointer font-semibold">AI suggestion: {suggestion.recommendation ? RECOMMENDATIONS[suggestion.recommendation] : "No clear answer"}</summary>
              <p className="mt-2 text-muted-foreground">This is only a suggestion, and it can be wrong. Its feedback is filled in below for you to check and edit.</p>
              <dl className="mt-3 flex flex-col gap-2">{RATINGS.map(([k, name]) => { const r = suggestion.ratings?.[k]; return r ? <div key={k}><dt className="font-medium">{name}: {RESULTS[r.result]}</dt>{r.notes ? <dd className="break-words text-muted-foreground">{r.notes}</dd> : null}</div> : null; })}</dl>
              {([["Corrections", suggestion.corrections], ["Ideas", suggestion.improvements]] as const).map(([name, list]) => list?.length ? <div key={name} className="mt-3"><p className="font-medium">{name}</p><ul className="list-disc pl-5 text-muted-foreground">{list.map((c, i) => <li key={i} className="break-words">{c}</li>)}</ul></div> : null)}</details> : null}
            {work.status === "changes" ? <p className="text-base text-muted-foreground">This is back with {work.personName}. You can review it again once they&apos;ve sent in a new version.</p>
              : latest ? <ActionForm action={saveDecision.bind(null, id, work.version)}>
                <Textarea id="feedback" name="note" label="Feedback for the volunteer" rows={5} maxLength={5000} defaultValue={suggestion?.feedback ?? ""} hint="They can read this in Bridge. It's required unless you're approving." />
                <Checkbox name="email" defaultChecked>Email {work.personName} about this decision</Checkbox>
                <div className="flex flex-wrap gap-2">
                  {work.status === "approved" ? null : <SubmitButton size="sm" name="decision" value="approved">Approve</SubmitButton>}
                  <SubmitButton size="sm" variant="outline" name="decision" value="changes">Request changes</SubmitButton>
                  {work.status === "rejected" ? null : <SubmitButton size="sm" variant="ghost" name="decision" value="rejected">Don&apos;t accept</SubmitButton>}
                </div>
                <p className="text-sm text-muted-foreground">Approving doesn&apos;t publish anything and doesn&apos;t approve hours.</p>
              </ActionForm> : null}
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-border p-5"><h2 className="text-lg font-semibold">Service hours</h2>
            {!hours ? <p className="text-base text-muted-foreground">The hours request is still being recorded. It will appear once the volunteer opens Bridge again.</p> : hours.status === "Submitted" ? <>
              <p className="text-base">{work.personName} asked for {work.hoursAsked} {work.hoursAsked === 1 ? "hour" : "hours"}.{w.hours.from === "spent" ? ` This usually takes ${w.hours.guide[0]} to ${w.hours.guide[1]} hours.` : ""}{unusualHours(w, data) ? <strong className="font-semibold"> That&apos;s more than usual, so please check it.</strong> : null}</p>
              <HoursDecision key={hours.id} hoursId={hours.id} asked={work.hoursAsked ?? 0} max={20} /></>
              : <p className="text-base">{hours.status === "Approved" ? `${hours.requestedHours ?? work.hoursAsked} hours approved.` : "These hours weren't approved."}</p>}
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-border p-5"><h2 className="text-lg font-semibold">Publication</h2>
            {w.publishes ? <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-base"><dt className="text-muted-foreground">Permission</dt><dd>{PERMISSION_LABEL[permission]}{work.guardianAt ? `, ${work.guardianName} on ${day(work.guardianAt)}` : ""}</dd><dt className="text-muted-foreground">Credit</dt><dd>{work.credit || "None given"}</dd><dt className="text-muted-foreground">License</dt><dd>{work.share === "yes" ? licenseOf(w.id, data) : "None"}</dd></dl> : null}
            {w.publishes ? <ActionForm className="gap-3" action={saveCollection.bind(null, id)}><Select key={work.collection} name="collection" label="Library collection" defaultValue={work.collection ?? ""}><option value="">None yet</option>{COLLECTIONS.map((c) => <option key={c}>{c}</option>)}</Select><SubmitButton size="sm" variant="outline" className="self-start">Save collection</SubmitButton></ActionForm> : null}
            {work.deliveries.length ? <ul className="flex flex-col divide-y divide-border border-y border-border text-base">{work.deliveries.map((d) => <li key={d.id} className="flex flex-col gap-1 py-3"><strong className="font-semibold">{d.organization}</strong>
              <Facts items={[d.submittedAt ? `Sent ${day(d.submittedAt)}` : null, d.publishedAt ? `Published ${day(d.publishedAt)}` : null, d.acceptedAt ? `Accepted ${day(d.acceptedAt)}` : null, d.declinedAt ? `Declined ${day(d.declinedAt)}` : null, d.resolvedAt ? `Fixed ${day(d.resolvedAt)}` : null, `Version ${d.version}`]} />{d.reference ? <span className="text-muted-foreground">{d.reference}</span> : null}{d.url ? <a className={`${textLink} break-all`} href={d.url} target="_blank" rel="noopener noreferrer">{d.url}</a> : null}
              <ActionForm action={dropDelivery.bind(null, id, d.id)} confirm={`Remove the record for ${d.organization}?`}><SubmitButton size="sm" variant="ghost" className="self-start">Remove</SubmitButton></ActionForm></li>)}</ul> : null}
            {blocked && !work.deliveries.length ? <p className="text-base text-muted-foreground">{blocked}</p> : <details open={!work.deliveries.length}><summary className="cursor-pointer text-base font-medium text-link">Record what happened</summary>
              <ActionForm className="mt-3 gap-3" action={saveDelivery.bind(null, id)}>
                <p className="text-base text-muted-foreground">Write down what you&apos;ve already done or heard. Bridge doesn&apos;t contact the organization.</p>
                <Input name="organization" label="Organization" defaultValue={work.deliveries[0]?.organization ?? role?.destination} maxLength={120} required />
                <Select name="stage" label="What happened" defaultValue="submitted">{Object.entries(STAGES).filter(([k]) => k !== "resolved" || w.id === "accessibility").map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</Select>
                <Input name="on" type="date" label="Date" defaultValue={today} max={today} required />
                <Input name="url" type="url" label="Public link (optional)" placeholder="https://" /><Input name="reference" label="Receipt or note (optional)" maxLength={300} />
                <Checkbox name="email">If it&apos;s published, email the volunteer</Checkbox>
                <SubmitButton size="sm" variant="outline" className="self-start">Save</SubmitButton>
              </ActionForm></details>}
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-border p-5"><h2 className="text-lg font-semibold">Notes and history</h2>
            <ActionForm className="gap-3" action={saveNote.bind(null, id)}><Textarea id="internal-note" name="note" label="Note for other directors" rows={2} maxLength={5000} hint="The volunteer never sees this." /><SubmitButton size="sm" variant="outline" className="self-start">Add note</SubmitButton></ActionForm>
            <ol className="flex flex-col gap-3 text-base">{work.events.map((e) => <li key={e.id}><p><strong className="font-semibold">{e.actorName}</strong> {SAID[e.kind] ?? "updated it"}{WITH_ORG.includes(e.kind) ? ` ${e.note}` : ""}<span className="text-muted-foreground">, {day(e.at)}{e.version ? `, version ${e.version}` : ""}</span></p>{e.note && !WITH_ORG.includes(e.kind) ? <p className="mt-0.5 whitespace-pre-line break-words text-muted-foreground">{e.note}</p> : null}</li>)}</ol>
          </section>
        </aside>
      </div>
    </DashboardPage>
  );
}
