import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClasses, DashboardHeader, DashboardPage, DataCell, DataRow, DataTable, Figures, Input, Notice, ProgressBar, Row, Rows, SectionTitle, Select, StatusBadge, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { CopyText } from "@/app/clubs/[team]/fundraisers/[id]/share/ShareTools";
import { staffPage } from "@/lib/clubs/access";
import { clock, dollars, longDate, shortDate } from "@/lib/clubs/domain";
import { APPROVAL, EVENT_LABEL, eventProblems, JOIN_CLOSED, joinState } from "@/lib/clubs/event-rules";
import { eventBoard, findEvent } from "@/lib/clubs/events";
import { daysBetween, STAGE_LABEL } from "@/lib/clubs/follow-up";
import { allClubs } from "@/lib/clubs/records";
import { pretendToday } from "@/lib/clubs/reminders";
import { BRIDGE_URL } from "@/lib/urls";
import { inviteClub, markContact, remindNow } from "../../actions";
import { close, open } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Event" };

/** One event on one page: is it going ahead, what each club has sold, and who needs a push today. */
export default async function EventBoardPage({ params, searchParams }: { params: Promise<{ event: string }>; searchParams: Promise<{ today?: string }> }) {
  const [, e, { today }] = await Promise.all([staffPage(), params.then((p) => findEvent(p.event)), searchParams]);
  if (!e) notFound();
  const day = pretendToday(today ?? null), [b, clubs] = await Promise.all([eventBoard(e, day), e.status === "open" ? allClubs() : []]), days = daysBetween(day, e.eventDate), problems = e.status === "draft" ? eventProblems(e, day) : [], state = joinState(e, b.clubs.length, day);
  const push = e.status === "open" ? b.clubs.filter((c) => c.trouble) : [], n = (x: number, one: string) => `${x} ${one}${x === 1 ? "" : "s"}`, isLive = e.status === "open";
  return (
    <DashboardPage width="lg">
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href="/admin/clubs/events">Events</Link></p>
      <DashboardHeader title={e.title} description={[longDate(e.eventDate), e.startTime && clock(e.startTime), e.location].filter(Boolean).join(" · ")} actions={<div className="flex items-center gap-4"><StatusBadge status={EVENT_LABEL[e.status]} />{isLive || e.status === "draft" ? <Link className={buttonClasses({ variant: "outline", size: "sm" })} href={`/admin/clubs/events/${e.slug}/edit`}>Edit</Link> : null}</div>} />

      {e.status === "draft" ? <section className="rounded-3xl bg-muted p-6 sm:p-9">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{problems.length ? "Before you open it" : "Ready to open"}</h2>
        {problems.length ? <><ul className="mt-4 flex list-disc flex-col gap-1.5 pl-5 text-base">{problems.map((p) => <li key={p}>{p}</li>)}</ul><Link className={`${buttonClasses({ size: "lg" })} mt-6`} href={`/admin/clubs/events/${e.slug}/edit`}>Fill it in</Link></>
          : <><p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">Once the first club joins, the day, price and ticket numbers can&apos;t change.</p><ActionForm className="mt-6 items-start" action={open.bind(null, e.id)}><SubmitButton size="lg" pending="Opening…">Open it to clubs</SubmitButton></ActionForm></>}
      </section> : null}

      {e.status === "cancelled" ? <Figures large items={[{ label: "Left to refund", value: dollars(b.owed.reduce((n, o) => n + o.cents, 0)) }, { label: "Payments", value: String(b.owed.length) }, { label: "Clubs that were coming", value: String(b.left) }]} /> : null}
      {isLive || e.status === "ended" ? <section className="flex flex-col gap-5">
        <Figures large items={[{ label: "Tickets sold", value: String(b.sold) }, { label: "For the projects", value: dollars(b.money.net) }, { label: b.live === b.clubs.length ? "Clubs, all live" : `Clubs, ${b.live} live`, value: String(b.clubs.length) }, { label: days > 0 ? "Days left" : days === 0 ? "It's today" : "Days ago", value: String(Math.abs(days)) }]} />
        {e.minTickets && b.goNoGo && isLive ? <><ProgressBar value={Math.min(b.sold, e.minTickets)} max={e.minTickets} label={`${b.sold} of ${e.minTickets} tickets needed`} /><p className="text-base font-medium">{b.goNoGo.line}</p></> : null}
        {e.depositDue && isLive && e.depositDue >= day ? <p className="text-base font-medium">Deposit due {longDate(e.depositDue)}{daysBetween(day, e.depositDue) <= 3 ? `. ${["That's today", "That's tomorrow"][daysBetween(day, e.depositDue)] ?? `${daysBetween(day, e.depositDue)} days left`}.` : "."}</p> : null}
        <p className="text-base text-muted-foreground">{dollars(b.money.collected)} collected, less {dollars(b.money.costs)} for the venue at {dollars(e.costCents)} a ticket, {dollars(b.money.sponsor)} for Hack Club and {dollars(b.money.fees)} in payment fees.{b.spots && state === "open" ? ` Room for ${n(b.spots, "more club")}.` : ""}{b.left ? ` ${n(b.left, "club")} left.` : ""}</p>
      </section> : null}

      {isLive ? <section className="flex flex-col gap-3">
        <div><SectionTitle>Send this to clubs</SectionTitle><p className="mt-1 text-base text-muted-foreground">{state === "open" ? `One link for everyone. New clubs fill in one short page. Let them in from To do, and they're in the event. Open until ${longDate(e.joinBy)}.` : JOIN_CLOSED[state as "late"]}</p></div>
        {state === "open" ? <><CopyText text={`${BRIDGE_URL}/join?event=${e.slug}`} single />
          <details><summary className="cursor-pointer text-base font-medium text-link">Make a link that skips your review</summary>
            <ActionForm className="mt-4" action={inviteClub}><p className="text-base text-muted-foreground">For one club you already trust. Its first leader gets in right away.</p><input type="hidden" name="event" value={e.id} /><input type="hidden" name="projectId" value={e.projectIds[0]} />
              <div className="grid gap-4 sm:grid-cols-2"><Select label="A club we know" name="teamId" id="event-team" defaultValue=""><option value="">New club</option>{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select><Input label="Or a new club's name" name="name" id="event-club" maxLength={160} /></div>
              <div><SubmitButton variant="secondary" pending="Making it…">Make the link</SubmitButton></div></ActionForm></details></> : null}
      </section> : null}

      {isLive && b.clubs.length ? <section className="flex flex-col gap-4">
        <SectionTitle>{push.length ? `${n(push.length, "club")} to message` : "Nobody is stuck"}</SectionTitle>
        {push.length ? <ul className="sr-rows">{push.map((c) => <li key={c.f.id}><details>
          <summary className="sr-row w-full cursor-pointer list-none"><span className="sr-row-main"><span className="sr-row-title">{c.f.teamName}</span><span className="sr-row-text">{c.trouble}</span></span><span className="sr-row-side">{c.contactedOn === day ? "Messaged today" : `${c.sold} sold`}</span></summary>
          <div className="flex flex-col gap-5 pb-8 text-base">{c.message ? <CopyText label="Message to send yourself" text={c.message} /> : null}
            <div className="flex flex-wrap items-start gap-3"><ActionForm action={remindNow.bind(null, c.f.teamId, c.f.id)}><SubmitButton size="sm" variant="secondary" pending="Sending…">{c.stage === "with-advisor" ? "Email their advisor" : "Email them for me"}</SubmitButton></ActionForm><ActionForm action={markContact.bind(null, c.f.teamId, c.contactedOn !== day)}><SubmitButton size="sm" variant="outline">{c.contactedOn === day ? "Didn't message them" : "I messaged them"}</SubmitButton></ActionForm></div></div>
        </details></li>)}</ul> : <p className="text-base text-muted-foreground">Clubs show up here when a yes is slow, a page isn&apos;t live, or nobody has bought in five days.</p>}
      </section> : null}

      {b.clubs.length ? <section className="flex flex-col gap-3"><SectionTitle>What each club raised</SectionTitle>
        <DataTable headers={["Club", "Tickets", "Collected", "For its project", { label: "Chaperone", hideBelow: "md" }, { label: "Where it is", hideBelow: "sm" }]}>{b.clubs.map((c) => <DataRow key={c.f.id}>
          <DataCell><Link className={textLink} href={`/clubs/${c.f.teamId}/fundraisers/${c.f.id}`}>{c.f.teamName}</Link><span className="block text-muted-foreground">{c.f.projectName}</span></DataCell><DataCell>{c.sold} of {e.ticketGoal}{c.lastSale ? <span className="block text-muted-foreground">Last sale {shortDate(c.lastSale)}</span> : null}</DataCell><DataCell>{dollars(c.money.collected)}</DataCell><DataCell>{dollars(c.money.net)}</DataCell><DataCell hideBelow="md">{c.f.chaperoneName ?? "Not yet"}<span className="block text-muted-foreground">{c.f.chaperonePhone}</span></DataCell><DataCell hideBelow="sm">{c.stage ? STAGE_LABEL[c.stage] : "Unknown"}<span className="block text-muted-foreground">{APPROVAL[c.approval]}</span></DataCell>
        </DataRow>)}</DataTable></section> : isLive ? <section className="flex flex-col gap-2"><SectionTitle>What each club raised</SectionTitle><p className="text-base text-muted-foreground">No clubs yet. Once one joins, you&apos;ll see its tickets, its money and its last sale here.</p></section> : null}

      {b.sold ? <p><Link className={buttonClasses({ variant: "outline", size: "lg" })} href={`/admin/clubs/events/${e.slug}/door`}>Door list</Link></p> : null}
      {b.owed.length ? <section className="flex flex-col gap-3"><Notice tone="warning">These people bought from a cancelled page and haven&apos;t been refunded. Refund them in Givebutter, and they&apos;ll drop off this list.</Notice><Rows>{b.owed.map((o) => <Row key={o.id} title={o.buyer} text={o.club} side={dollars(o.cents)} />)}</Rows></section> : null}

      {isLive ? <section className="flex flex-wrap items-start gap-3 border-t border-border pt-6">
        {days <= 0 ? <ActionForm action={close.bind(null, e.id, "ended")} confirm="Finish this event? Every club's page closes, and nobody can pay after this."><SubmitButton pending="Closing pages…">Finish the event</SubmitButton></ActionForm> : null}
        <ActionForm action={close.bind(null, e.id, "cancelled")} confirm={`Cancel ${e.title}? Every club's page closes and we email their leaders. You'll have to refund ${n(b.sold, "ticket")} in Givebutter. This can't be undone.`}><SubmitButton variant="ghost" pending="Cancelling…">Cancel the event</SubmitButton></ActionForm>
      </section> : e.status === "ended" || e.status === "cancelled" ? b.clubs.some((c) => c.f.status === "published" || c.f.status === "approved") ? <ActionForm className="items-start" action={close.bind(null, e.id, e.status)}><Notice tone="warning">Some clubs&apos; pages are still open.</Notice><SubmitButton pending="Closing pages…">Close the rest</SubmitButton></ActionForm> : null : null}
    </DashboardPage>
  );
}
