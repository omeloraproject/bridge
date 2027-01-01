import Link from "next/link";
import { Badge, buttonClasses, DashboardHeader, DashboardPage, Notice, Row, Rows, SectionTitle, textLink } from "@omelora/sunrise";
import { Facts } from "@/components/clubs/Facts";
import { Back } from "./Back";
import { StartWork } from "./StartWork";
import { JoinedRole } from "./JoinedRole";
import { fetchHoursForPerson } from "@/lib/airtable/hours";
import type { Opportunity } from "@/lib/opportunities/catalog";
import type { Workflow } from "@/lib/opportunities/schema";
import { day, permissionOf, statusLabel, statusTone } from "@/lib/opportunities/status";
import { acceptsNew, catchUp, topicsFor, type Me } from "@/lib/opportunities/work";
import type { ClaimedActivity } from "@/lib/airtable";
import { prisma } from "@/lib/prisma";

const hoursText = (n: number) => `${Math.round(n * 100) / 100} ${n === 1 ? "hour" : "hours"}`;

/** Everything about one ongoing role: what to do next, what's been sent in and where it stands. */
export async function Workspace({ person, role }: { person: Me; role: { claim: ClaimedActivity; opportunity: Opportunity; workflow: Workflow } }) {
  const { claim, opportunity: o, workflow: w } = role, here = `/activities/${encodeURIComponent(claim.id)}`;
  const load = () => prisma.work.findMany({ where: { personId: person.id, activityId: o.activityId }, orderBy: { updatedAt: "desc" }, include: { deliveries: true, events: { where: { internal: false, note: { not: null } }, orderBy: { at: "desc" }, take: 1 } } });
  let [works, hours] = await Promise.all([load(), fetchHoursForPerson(person.id)]);
  if (await catchUp(works, hours)) [works, hours] = await Promise.all([load(), fetchHoursForPerson(person.id)]);
  const topics = await topicsFor(o.activityId), open = acceptsNew(claim);
  const creditOf = (id: string | null) => hours.find((h) => h.id === id), mine = hours.filter((h) => h.linkedActivityIds.includes(o.activityId));
  const approved = mine.filter((h) => h.status === "Approved").reduce((n, h) => n + (h.hoursRequested ?? 0), 0), waiting = mine.filter((h) => h.status === "Submitted").reduce((n, h) => n + (h.hoursRequested ?? 0), 0);
  const fix = works.find((x) => x.status === "changes"), draft = works.find((x) => x.status === "draft"), ask = works.find((x) => x.version > 0 && permissionOf(x, w.publishes) === "guardian"), current = fix ?? draft;
  const sent = works.filter((x) => x.version > 0), shared = works.filter((x) => x.deliveries.some((d) => d.publishedAt || d.acceptedAt)).length;

  return (
    <DashboardPage width="md">
      <JoinedRole slug={o.slug} />
      <Back href="/activities">My Activities</Back>
      <DashboardHeader title={o.title} description={o.summary} />

      {fix ? <Panel title="A reviewer asked for changes" text={<>{fix.title}{fix.events[0]?.note ? <span className="mt-2 block whitespace-pre-line text-foreground">{fix.events[0].note}</span> : null}</>}><Link className={buttonClasses({ size: "lg" })} href={`${here}/work/${fix.id}`}>Make changes</Link></Panel>
        : draft ? <Panel title={`Continue your ${w.noun}`} text={draft.title && !draft.title.startsWith("Untitled") ? draft.title : `You started this on ${day(draft.createdAt)}.`}><Link className={buttonClasses({ size: "lg" })} href={`${here}/work/${draft.id}`}>Continue</Link></Panel> : null}
      {ask ? <Notice><Link className={textLink} href={`${here}/work/${ask.id}`}>{ask.title}</Link> needs a parent or guardian&apos;s permission before it can be published. Open it to get the link to send them.</Notice> : null}

      {sent.length ? <section className="flex flex-col gap-3">
        <SectionTitle>Your contributions</SectionTitle>
        <Facts items={[`${hoursText(approved)} approved`, waiting ? `${hoursText(waiting)} under review` : null, w.kind === "resource" && shared ? `${shared} published or delivered` : null]} />
        <Rows>{sent.map((x) => {
          const label = statusLabel(x), credit = creditOf(x.hoursId);
          return <Row key={x.id} link={Link} href={`${here}/work/${x.id}`} title={w.kind === "service" ? period(x.data) || x.title : x.title}
            text={<Facts items={[`Sent ${day(x.submittedAt)}`, credit?.status === "Approved" ? `${hoursText(credit.hoursRequested ?? 0)} approved` : credit?.status === "Rejected" ? "Hours not approved" : x.hoursAsked ? `${hoursText(x.hoursAsked)} requested` : null]} />}
            side={<Badge variant={statusTone(label)}>{label}</Badge>} />;
        })}</Rows>
      </section> : null}

      <section id="start" className="flex scroll-mt-6 flex-col gap-3">
        <SectionTitle>{sent.length || current ? `Start another ${w.noun}` : w.kind === "service" ? "Add your hours" : `Start your first ${w.noun}`}</SectionTitle>
        {open ? <>
          {w.kind === "service" && !sent.length ? <p className="text-base leading-relaxed text-muted-foreground">Once you&apos;ve tutored and have your official report, add your hours here. Each record covers different dates.</p> : null}
          <StartWork claimId={claim.id} base={here} topics={topics} own={w.kind === "service" ? "Add tutoring hours" : o.topics ? "Use my own idea" : `Start a ${w.noun}`} quiet={!!current || topics.some((t) => t.left > 0)} />
        </> : <p className="text-base text-muted-foreground">This opportunity isn&apos;t taking new assignments right now. You can still finish anything you&apos;ve started.</p>}
      </section>

      {works.filter((x) => x.status === "draft" && x.id !== current?.id).length ? <section className="flex flex-col gap-3"><SectionTitle>Other drafts</SectionTitle>
        <Rows>{works.filter((x) => x.status === "draft" && x.id !== current?.id).map((x) => <Row key={x.id} link={Link} href={`${here}/work/${x.id}`} title={x.title || `Untitled ${w.noun}`} text={`Last saved ${day(x.updatedAt)}`} />)}</Rows></section> : null}

      <section className="flex flex-col gap-3">
        <SectionTitle>How it works</SectionTitle>
        <ol className="flex flex-col divide-y divide-border border-y border-border">{o.steps.map((s, i) => (
          <li key={s.title} className="grid grid-cols-[2rem_1fr] py-4 text-base leading-relaxed"><span className="font-semibold tabular-nums text-muted-foreground" aria-hidden="true">{i + 1}</span>
            <div><p className="font-semibold">{s.title}</p><p className="text-muted-foreground">{s.text}</p>{s.link ? <a className={`${textLink} mt-1 inline-block`} href={s.link.href} target="_blank" rel="noopener noreferrer">{s.link.label}</a> : null}</div></li>
        ))}</ol>
        <p className="text-base leading-relaxed text-muted-foreground"><strong className="font-semibold text-foreground">What happens next. </strong>{o.next}</p>
      </section>

      <section className="grid gap-8 sm:grid-cols-2">
        <div><h2 className="text-lg font-semibold">What you&apos;ll need</h2><ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-base leading-relaxed text-muted-foreground">{o.materials.map((m) => <li key={m}>{m}</li>)}</ul></div>
        <div><h2 className="text-lg font-semibold">Example</h2><p className="mt-2 text-base leading-relaxed text-muted-foreground">{o.example}</p></div>
      </section>
      <section><h2 className="text-lg font-semibold">Helpful links</h2><ul className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-base">{o.links.map((l) => <li key={l.href}><a className={textLink} href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a></li>)}</ul></section>
    </DashboardPage>
  );
}

function Panel({ title, text, children }: { title: string; text: React.ReactNode; children: React.ReactNode }) {
  return <section className="flex flex-col items-start gap-4 rounded-2xl bg-primary-soft p-6 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><h2 className="text-lg font-semibold">{title}</h2><p className="mt-1 break-words text-base leading-relaxed text-muted-foreground">{text}</p></div><div className="shrink-0">{children}</div></section>;
}
function period(data: unknown) {
  const d = data as { start?: string; end?: string; subject?: string } | null;
  return d?.start && d.end ? `${d.subject ? `${d.subject}, ` : ""}${day(`${d.start}T12:00:00Z`)}${d.end === d.start ? "" : ` to ${day(`${d.end}T12:00:00Z`)}`}` : "";
}
