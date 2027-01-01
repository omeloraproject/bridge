import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, buttonClasses, DashboardHeader, DashboardPage, Notice, SectionTitle } from "@omelora/sunrise";
import { CopyText } from "@/components/clubs/CopyText";
import { Facts } from "@/components/clubs/Facts";
import { Back } from "@/components/work/Back";
import { Editor } from "@/components/work/Editor";
import { Reopen } from "@/components/work/Reopen";
import { WorkView } from "@/components/work/WorkView";
import { fetchHoursForPerson } from "@/lib/airtable/hours";
import { present, sectionsOf } from "@/lib/opportunities/schema";
import { canEdit, day, permissionOf, statusLabel, statusTone } from "@/lib/opportunities/status";
import { catchUp, dataOf, me, roleFor } from "@/lib/opportunities/work";
import { prisma } from "@/lib/prisma";
import { BRIDGE_URL } from "@/lib/urls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Assignment" };

const SAID: Record<string, string> = { submitted: "You submitted it", in_review: "A reviewer opened it", changes: "Changes requested", approved: "Approved", rejected: "Not accepted", reopened: "Reopened for changes", permission: "A parent or guardian gave permission", delivered: "Sent", published: "Published", accepted: "Accepted" };

export default async function WorkPage({ params, searchParams }: { params: Promise<{ slug: string; work: string }>; searchParams: Promise<{ sent?: string }> }) {
  const { slug, work: id } = await params, claimId = decodeURIComponent(slug), person = await me();
  if (!person) notFound();
  const [role, just] = await Promise.all([roleFor(person.id, claimId), searchParams]);
  const load = () => prisma.work.findFirst({ where: { id, personId: person.id }, include: { deliveries: true, files: { select: { id: true, name: true, type: true } }, events: { where: { internal: false }, orderBy: { at: "desc" } }, topic: { select: { title: true, detail: true } } } });
  let work = await load();
  if (!role || !work || work.activityId !== role.opportunity.activityId) notFound();
  const hours = await fetchHoursForPerson(person.id);
  if (await catchUp([work], hours)) work = (await load())!;
  const { workflow: w, opportunity: o } = role, back = `/activities/${encodeURIComponent(claimId)}`, data = dataOf(work.data), files = Object.fromEntries(work.files.map((f) => [f.id, { name: f.name, type: f.type, href: `/api/work/${id}/files/${f.id}` }]));
  const feedback = work.events.find((e) => e.note && ["changes", "rejected", "approved"].includes(e.kind));
  const crumbs = <Back href={back}>{o.title}</Back>;

  if (canEdit(work.status)) return (
    <DashboardPage width="md">
      {crumbs}
      <DashboardHeader title={work.status === "changes" ? "Make your changes" : work.version || work.saves ? `Your ${w.noun}` : `Start your ${w.noun}`} description={work.topic ? `${work.topic.title}. ${work.topic.detail}` : undefined} />
      {work.status === "changes" && feedback ? <Notice tone="warning"><strong className="font-semibold">From your reviewer</strong><span className="mt-1 block whitespace-pre-line">{feedback.note}</span></Notice> : null}
      <Editor id={work.id} workflowId={w.id} back={back} initial={data} saves={work.saves} files={files} canDelete={work.status === "draft" && work.version === 0} again={work.version > 0} />
    </DashboardPage>
  );

  const credit = hours.find((h) => h.id === work.hoursId), label = statusLabel(work), permission = permissionOf(work, w.publishes);
  const asked = credit?.status === "Approved" ? `${credit.hoursRequested ?? 0} hours approved` : credit?.status === "Rejected" ? "Hours not approved" : work.hoursAsked ? `${work.hoursAsked} ${work.hoursAsked === 1 ? "hour" : "hours"} requested` : null;
  return (
    <DashboardPage width="md">
      {crumbs}
      <DashboardHeader title={work.title} description={<span className="flex flex-wrap items-center gap-3"><Badge variant={statusTone(label)}>{label}</Badge><Facts items={[`Sent ${day(work.submittedAt)}`, asked, work.version > 1 ? `Version ${work.version}` : null]} /></span>} />
      {just.sent ? <Notice tone="success"><strong className="font-semibold">Thank you. Your {w.noun} has been submitted.</strong><span className="mt-1 block">{o.next}{just.sent === "late" ? " Your hours are taking a little longer to record, and they'll appear the next time you visit." : ""}</span></Notice> : null}
      {feedback && work.status !== "submitted" ? <section className="flex flex-col gap-2"><SectionTitle>Feedback</SectionTitle><p className="whitespace-pre-line text-base leading-relaxed">{feedback.note}</p></section> : null}
      {permission === "guardian" ? <section className="flex flex-col gap-3"><SectionTitle>Ask a parent or guardian</SectionTitle><p className="text-base leading-relaxed text-muted-foreground">Because you&apos;re under 18, we need their permission before we publish your work. Send them this private link. Your service hours don&apos;t depend on it.</p><CopyText single label="Permission link" text={`${BRIDGE_URL}/permission/${work.guardianToken}`} /></section> : null}
      {work.deliveries.length ? <section className="flex flex-col gap-2"><SectionTitle>Where it went</SectionTitle><ul className="flex flex-col divide-y divide-border border-y border-border">{work.deliveries.map((d) => (
        <li key={d.id} className="py-3 text-base"><span className="font-semibold">{d.organization}</span> <span className="text-muted-foreground">{d.acceptedAt ? `accepted it on ${day(d.acceptedAt)}` : d.publishedAt ? `published on ${day(d.publishedAt)}` : d.declinedAt ? `decided not to use it on ${day(d.declinedAt)}` : `received it on ${day(d.submittedAt)} and hasn't replied yet`}</span>{d.url && (d.publishedAt || d.acceptedAt) ? <> <a className="font-medium text-link underline underline-offset-2" href={d.url} target="_blank" rel="noopener noreferrer">View it</a></> : null}</li>
      ))}</ul></section> : null}
      <div className="flex flex-wrap gap-3">
        <Link className={buttonClasses({ size: "lg" })} href={`${back}#start`}>{w.kind === "service" ? "Add more hours" : `Start another ${w.noun}`}</Link>
        {w.kind === "resource" ? <a className={buttonClasses({ size: "lg", variant: "outline" })} href={`/api/work/${id}/pdf?for=student`} target="_blank" rel="noopener noreferrer">Open as PDF</a> : null}
        {w.kind === "resource" && sectionsOf(w).some((s) => s.audience === "teacher" || s.fields.some((f) => f.type === "list" && f.of?.some((x) => x.audience === "teacher"))) ? <a className={buttonClasses({ size: "lg", variant: "outline" })} href={`/api/work/${id}/pdf?for=teacher`} target="_blank" rel="noopener noreferrer">Open the answer key</a> : null}
        {work.status === "approved" && w.kind === "resource" ? <Reopen id={work.id} /> : null}
      </div>
      <WorkView sections={present(w, data)} files={files} />
      <section className="flex flex-col gap-2"><SectionTitle>History</SectionTitle><ul className="flex flex-col gap-1.5 text-base text-muted-foreground">{work.events.filter((e) => SAID[e.kind]).map((e) => <li key={e.id}>{SAID[e.kind]}{e.version && e.version > 1 && e.kind === "submitted" ? ` again` : ""} on {day(e.at)}</li>)}</ul></section>
    </DashboardPage>
  );
}
