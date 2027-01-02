import { Facts } from "@/components/clubs/Facts";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClasses, DashboardHeader, DashboardPage, DataCell, DataRow, DataTable, Figures, Input, Notice, ProgressBar, Row, Rows, SectionTitle, StatusBadge, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { InviteClub } from "@/components/clubs/InviteClub";
import { CopyText } from "@/components/clubs/CopyText";
import { staffPage } from "@/lib/clubs/access";
import { dollars, hours, longDate, shortDate } from "@/lib/clubs/domain";
import { APPROVAL, costOpen, EVENT_LABEL, eventProblems, extraForFee, goalLine, JOIN_CLOSED, joinState } from "@/lib/clubs/event-rules";
import { eventInAirtable, pageRecordUrl } from "@/lib/clubs/event-record";
import { eventBoard, findEvent } from "@/lib/clubs/events";
import { daysBetween, STAGE_LABEL } from "@/lib/clubs/follow-up";
import { groupChats } from "@/lib/clubs/chats";
import { pretendToday } from "@/lib/clubs/reminders";
import { heads, unsigned } from "@/lib/clubs/guest-rules";
import { guestLists } from "@/lib/clubs/guests";
import { canSendPhotos } from "@/lib/clubs/photo-rules";
import { whatTheySent, whoSent, type Sent } from "@/lib/clubs/photos";
import { BRIDGE_URL, ticketPage } from "@/lib/urls";
import { askForPhotos, markContact, remindNow } from "../../actions";
import { close, open, remove, saveCost, saveToAirtable } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fundraiser" };

/** One event on one page: is it going ahead, what each club has sold, and who needs a push today. */
export default async function EventBoardPage({ params, searchParams }: { params: Promise<{ event: string }>; searchParams: Promise<{ today?: string }> }) {
  const [, e, { today }] = await Promise.all([staffPage(), params.then((p) => findEvent(p.event)), searchParams]);
  if (!e) notFound();
  const day = pretendToday(today ?? null), [b, lists, chats] = await Promise.all([eventBoard(e, day), guestLists({ sharedEventId: e.id }), e.status === "open" ? groupChats().then((x) => x.chats.filter((c) => c.sentTo.includes(e.title)).map((c) => c.name)).catch((error) => { console.error("[events] chats", error); return null; }) : []]), days = daysBetween(day, e.eventDate), problems = e.status === "draft" ? eventProblems(e, day) : [], state = joinState(e, b.clubs.length, day);
  const push = e.status === "open" ? b.clubs.filter((c) => c.trouble) : [], n = (x: number, one: string) => `${x} ${one}${x === 1 ? "" : "s"}`, isLive = e.status === "open", over = days < 0;
  const coming = lists.reduce((x, l) => x + heads(l), 0), forms = lists.reduce((x, l) => x + unsigned(l), 0), blank = lists.flatMap((l) => l.unnamed).reduce((x, u) => x + u.quantity, 0), waiting = lists.reduce((x, l) => x + l.unpaid.length, 0);
  // Once the day has come, every club whose page went live. The ones we're still waiting on come first.
  const could = days <= 0 && e.status !== "cancelled" ? b.clubs.filter((c) => c.f.airtableId && canSendPhotos(c.f, day)) : [];
  const [files, logged, record] = await Promise.all([could.length ? whatTheySent(could.map((c) => c.f.airtableId!)) : null, could.length ? whoSent(could.map((c) => c.f.id)) : null, eventInAirtable(e, b.clubs.map((c) => c.f), b.money.collected)]);
  // Cash and costs someone added in Airtable count here too, so this page and Money Kept there agree.
  const own = record.own, added = { money: own?.otherMoney ?? 0, costs: own?.otherCosts ?? 0 }, down = !record.reached || !b.reached || !chats, missing = !down && e.status !== "draft" && (!own || own.behind);
  // Airtable has the photos themselves. If it isn't answering, we still know who has sent some.
  const sentBy = (f: { id: string; airtableId: string | null }): Sent & { done: boolean } => { const s = files?.get(f.airtableId!); return s ? { ...s, done: s.count > 0 } : { count: 0, previews: [], answered: !!logged?.feedback.has(f.id), feedback: "", done: !!logged?.photos.has(f.id) }; };
  const clubsSent = could.map((c) => ({ f: c.f, sent: sentBy(c.f) })).sort((x, y) => Number(x.sent.done) - Number(y.sent.done) || x.f.teamName.localeCompare(y.f.teamName)), neverLive = could.length ? b.clubs.length - could.length : 0, withPhotos = clubsSent.filter((c) => c.sent.done).length;
  const goal = e.ticketTarget ? { ...e, ticketTarget: e.ticketTarget } : null;
  return (
    <DashboardPage width="lg">
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href="/admin/clubs/events">Fundraisers</Link></p>
      <DashboardHeader title={e.title} description={<Facts items={[longDate(e.eventDate), hours(e), e.location]} />} actions={<div className="flex items-center gap-4"><StatusBadge status={EVENT_LABEL[e.status]} />{(isLive && !over) || e.status === "draft" ? <Link className={buttonClasses({ variant: "outline", size: "sm" })} href={`/admin/clubs/events/${e.slug}/edit`}>Edit</Link> : null}</div>} />

      {down ? <Notice tone="warning">We couldn&apos;t reach Airtable, so this page can&apos;t show cash and costs added there, clubs that need follow-up, or their photos. Ticket sales and guests are up to date, and everything in Bridge is saved. Please refresh the page in a few minutes.</Notice> : null}
      {missing ? <ActionForm className="items-start" action={saveToAirtable.bind(null, e.id)}><Notice tone="warning">{own ? "Airtable doesn't have this fundraiser's latest details yet. Everything in Bridge is saved, and Airtable will update overnight. You can also update it now." : "This fundraiser isn't in Airtable yet. Everything in Bridge is saved, and it will be added overnight. Please don't add it by hand. You can also add it now."}</Notice><SubmitButton variant="secondary" pending="Updating…">Update Airtable</SubmitButton></ActionForm> : null}

      {record.twin ? <Notice tone="warning">{record.twin.likely ? "Airtable has another record for this day that may be the same fundraiser, which would count its money twice: " : "Airtable has another record for this day. If it's the same fundraiser, its money would be counted twice: "}<a className={textLink} href={record.twin.url} target="_blank" rel="noopener noreferrer">{record.twin.name}</a>. If it is the same one, please move anything you need from it to the record Bridge keeps, and then delete it.{record.twin.likely ? "" : " If it's a different fundraiser, no changes are needed."}</Notice> : null}

      {e.status === "draft" ? <section className="rounded-3xl bg-muted p-6 sm:p-9">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{problems.length ? "Before you open registration" : "Ready to open"}</h2>
        {problems.length ? <><ul className="mt-4 flex list-disc flex-col gap-1.5 pl-5 text-base">{problems.map((p) => <li key={p}>{p}</li>)}</ul><Link className={`${buttonClasses({ size: "lg" })} mt-6`} href={`/admin/clubs/events/${e.slug}/edit`}>Complete the details</Link></>
          : <><p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">The date, price and ticket numbers are locked once the first club joins.</p><ActionForm className="mt-6 items-start" action={open.bind(null, e.id)}><SubmitButton size="lg" pending="Opening…">Open registration</SubmitButton></ActionForm></>}
      </section> : null}

      {e.status === "cancelled" ? <Figures large items={[{ label: "Left to refund", value: dollars(b.owed.reduce((n, o) => n + o.cents, 0)) }, { label: "Payments", value: String(b.owed.length) }, { label: "Registered clubs", value: String(b.left) }]} /> : null}
      {isLive || e.status === "ended" ? <section className="flex flex-col gap-5">
        <Figures large items={[{ label: e.ticketTarget ? `Tickets sold, of ${e.ticketTarget}` : "Tickets sold", value: String(b.sold) }, { label: "For the projects", value: dollars(b.money.net + added.money - added.costs) }, { label: b.clubs.length && b.live < b.clubs.length ? `Clubs, ${b.live} live` : "Clubs", value: String(b.clubs.length) }, { label: days > 0 ? "Days left" : days === 0 ? "It's today" : "Days ago", value: String(Math.abs(days)) }]} />
        {goal && isLive && !over && b.sold < goal.ticketTarget + extraForFee(goal) ? <p className="text-base font-medium">{goalLine(goal)}</p> : null}
        {e.minTickets && b.goNoGo && isLive && !over ? <><ProgressBar value={Math.min(b.sold, e.minTickets)} max={e.minTickets} label={`${b.sold} of ${e.minTickets} tickets needed`} /><p className="text-base font-medium">{b.goNoGo.line}</p></> : null}
        {e.depositDue && isLive && !over && e.depositDue >= day ? <p className="text-base font-medium">Deposit due {longDate(e.depositDue)}{daysBetween(day, e.depositDue) <= 3 ? `. ${["That's today", "That's tomorrow"][daysBetween(day, e.depositDue)] ?? `${daysBetween(day, e.depositDue)} days left`}.` : "."}</p> : null}
        <p className="text-base text-muted-foreground">{dollars(b.money.collected)} collected online, less {dollars(b.money.costs)} for the venue at {dollars(e.costCents)} per ticket, {dollars(b.money.sponsor)} for our fiscal sponsor and {dollars(b.money.fees)} in payment processing fees.{added.money ? ` Airtable adds ${dollars(added.money)} in Other Money${own?.received ? "" : ", which hasn't been confirmed as received"}.` : ""}{added.costs ? ` ${dollars(added.costs)} in Other Costs comes off.` : ""}{b.spots && state === "open" ? ` Room for ${n(b.spots, "more club")}.` : ""}{b.left ? ` ${n(b.left, "club")} no longer taking part.` : ""}</p>
        {costOpen(e, day) ? <details><summary className="cursor-pointer text-base font-medium text-link">Update the venue cost</summary>
          <ActionForm className="mt-4 items-start gap-4" action={saveCost.bind(null, e.id)}><p className="max-w-[60ch] text-base text-muted-foreground">Enter what the venue charged for each ticket sold. Every club&apos;s total and the Airtable records will update. For a bill that isn&apos;t per ticket, use Other Costs on this fundraiser&apos;s Airtable record.</p><Input label="Venue cost per ticket ($)" name="cost" required inputMode="decimal" defaultValue={(e.costCents / 100).toFixed(2)} /><SubmitButton pending="Saving…">Save</SubmitButton></ActionForm></details> : null}
      </section> : null}

      {isLive && !over ? <section className="flex flex-col gap-3">
        <div><SectionTitle>Club registration link</SectionTitle><p className="mt-1 text-base text-muted-foreground">{state === "open" ? `Share this link with any club. New clubs complete one short form and join the fundraiser once you approve them from To do. Registration is open until ${longDate(e.joinBy)}.` : JOIN_CLOSED[state as "late"]}</p></div>
        {state === "open" ? <><CopyText text={`${BRIDGE_URL}/join?event=${e.slug}`} single />
          <details><summary className="cursor-pointer text-base font-medium text-link">Create a pre-approved link</summary>
            <div className="mt-4 flex flex-col gap-5"><p className="text-base text-muted-foreground">For a club you&apos;ve already confirmed. Its first leader is approved automatically.</p><InviteClub id="event-club" event={e} projects={[]} /></div></details></> : null}
        <p className="text-base text-muted-foreground">{!chats ? "We couldn't load the group chat from Airtable." : chats.length ? <>Registered clubs are invited to the {new Intl.ListFormat("en-US").format(chats)} group chat. <Link className={textLink} href="/admin/clubs/chats">Change the chat</Link></> : <>This fundraiser doesn&apos;t have a group chat. <Link className={textLink} href="/admin/clubs/chats">Add one</Link></>}</p>
      </section> : null}

      {isLive && b.reached && b.clubs.length && (push.length || !over) ? <section className="flex flex-col gap-4">
        <SectionTitle>{push.length ? `${n(push.length, "club")} to message` : "No clubs need follow-up"}</SectionTitle>
        {push.length ? <ul className="sr-rows">{push.map((c) => <li key={c.f.id}><details>
          <summary className="sr-row w-full cursor-pointer list-none"><span className="sr-row-main"><span className="sr-row-title">{c.f.teamName}</span><span className="sr-row-text">{c.trouble}</span></span><span className="sr-row-side">{c.contactedOn === day ? "Messaged today" : `${c.sold} sold`}</span></summary>
          <div className="flex flex-col gap-5 pb-8 text-base">{c.message ? <CopyText label="Message to send" text={c.message} /> : null}
            <div className="flex flex-wrap items-start gap-3"><ActionForm action={remindNow.bind(null, c.f.teamId, c.f.id)}><SubmitButton size="sm" variant="secondary" pending="Sending…">{c.stage === "with-advisor" ? "Email their advisor" : "Email them"}</SubmitButton></ActionForm><ActionForm action={markContact.bind(null, c.f.teamId, c.contactedOn !== day)}><SubmitButton size="sm" variant="outline">{c.contactedOn === day ? "Mark as not contacted" : "Mark as contacted"}</SubmitButton></ActionForm></div></div>
        </details></li>)}</ul> : <p className="text-base text-muted-foreground">Clubs appear here when an approval is delayed, a page isn&apos;t live or there have been no sales in five days.</p>}
      </section> : null}

      {b.clubs.length ? <section className="flex flex-col gap-3"><div><SectionTitle>Team Fundraisers</SectionTitle><p className="mt-1 text-base text-muted-foreground">Each club&apos;s share of this fundraiser. {b.clubs.filter((c) => c.sold >= e.ticketGoal).length} of {b.clubs.length} {b.clubs.length === 1 ? "has" : "have"} reached {e.ticketGoal} tickets, which is when one counts.{added.money || added.costs ? " These amounts cover online sales only. Cash and other costs added in Airtable count toward the whole fundraiser, above." : ""}</p></div>
        <DataTable headers={["Club", "Tickets", "Collected online", "Online, for the project", { label: "Advisor or group lead", hideBelow: "md" }, { label: "Status", hideBelow: "sm" }]}>{b.clubs.map((c) => <DataRow key={c.f.id}>
          <DataCell><Link className={textLink} href={`/clubs/${c.f.teamId}/fundraisers/${c.f.id}`}>{c.f.teamName}</Link><span className="block text-muted-foreground">{c.f.projectName}</span><span className="block sm:hidden">{c.stage ? STAGE_LABEL[c.stage] : b.reached ? "Unknown" : "Not available"}</span><span className="block text-muted-foreground md:hidden">{c.f.chaperoneName ?? "No advisor or group lead yet"}</span></DataCell><DataCell>{c.sold} of {e.ticketGoal}{c.sold >= e.ticketGoal ? <span className="block font-medium text-[#0b5d3b]">Counts</span> : null}{c.lastSale ? <span className="block text-muted-foreground">Last sale {shortDate(c.lastSale)}</span> : null}</DataCell><DataCell>{dollars(c.money.collected)}</DataCell><DataCell>{dollars(c.money.net)}</DataCell><DataCell hideBelow="md">{c.f.chaperoneName ?? "Not yet"}<span className="block text-muted-foreground">{c.f.chaperonePhone}</span></DataCell><DataCell hideBelow="sm">{c.stage ? STAGE_LABEL[c.stage] : b.reached ? "Unknown" : "Not available"}<span className="block text-muted-foreground">{APPROVAL[c.approval]}</span></DataCell>
        </DataRow>)}</DataTable>
        {isLive ? <details><summary className="cursor-pointer text-base font-medium text-link">Remove a club</summary><ul className="sr-rows mt-2">{b.clubs.map((c) => <li key={c.f.id} className="sr-row"><span className="sr-row-main"><span className="sr-row-title">{c.f.teamName}</span><span className="sr-row-text">{n(c.sold, "ticket")} sold</span></span><ActionForm action={remove.bind(null, c.f.id)} confirm={`Remove ${c.f.teamName} from ${e.title}? Its page will close, and we'll email its leaders. ${c.sold ? `You'll need to refund ${n(c.sold, "ticket")} in Givebutter. ` : ""}This can't be undone.`}><SubmitButton size="sm" variant="outline" pending="Removing…">Remove</SubmitButton></ActionForm></li>)}</ul></details> : null}</section> : isLive ? <section className="flex flex-col gap-2"><SectionTitle>Team Fundraisers</SectionTitle><p className="text-base text-muted-foreground">No clubs have joined yet. Each club&apos;s ticket sales, proceeds and most recent sale will appear here.</p></section> : null}

      {clubsSent.length ? <section id="photos" className="flex scroll-mt-6 flex-col gap-3">
        <div><SectionTitle>Photos and feedback</SectionTitle><p className="mt-1 text-base text-muted-foreground">{withPhotos === clubsSent.length ? neverLive ? "Every club with a page has sent photos." : "Every club has sent photos." : `${withPhotos} of ${n(clubsSent.length, "club")} ${withPhotos === 1 ? "has" : "have"} sent photos. Clubs receive a link the day after the event, and one reminder a few days later.`}{neverLive ? ` ${n(neverLive, "club")} joined but never opened a page, so ${neverLive === 1 ? "it isn't" : "they aren't"} included.` : ""}{own ? <> <a className={textLink} href={own.url} target="_blank" rel="noopener noreferrer">View this fundraiser in Airtable</a></> : null}</p></div>
        {files || down ? null : <Notice tone="warning">We couldn&apos;t load the photos from Airtable. Please refresh the page in a moment.</Notice>}
        <DataTable headers={["Club", "Photos and feedback"]}>{clubsSent.map(({ f, sent }) => <DataRow key={f.id}><DataCell>{f.teamName}</DataCell><DataCell><div className="flex flex-col items-start gap-2">
          <span>{sent.done ? `${sent.count ? n(sent.count, "photo") : "Photos"}${sent.answered ? " and feedback" : ""}` : sent.answered ? "Feedback only, no photos yet" : "Not yet"}</span>
          {sent.previews.length ? <span className="flex flex-wrap gap-2">{sent.previews.map((x, i) => <a key={x.full} href={x.full} target="_blank" rel="noopener noreferrer" className="rounded-lg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={x.small} alt={`Photo ${i + 1} from ${f.teamName}. Open it full size`} loading="lazy" className="size-20 rounded-lg object-cover" /></a>)}</span> : null}
          {sent.feedback ? <p className="max-w-[60ch] whitespace-pre-wrap break-words"><span className="text-muted-foreground">What they&apos;d change:</span> {sent.feedback}</p> : null}
          {sent.done || sent.answered ? <a className={textLink} href={pageRecordUrl(f.airtableId!)} target="_blank" rel="noopener noreferrer">View in Airtable</a> : null}
          {sent.done ? null : <ActionForm className="items-start gap-2" action={askForPhotos.bind(null, f.teamId, f.id)}><SubmitButton size="sm" variant="outline" pending="Sending…">Send a reminder</SubmitButton></ActionForm>}
        </div></DataCell></DataRow>)}</DataTable>
      </section> : null}

      {(isLive || e.status === "ended") && b.clubs.length ? <section className="flex flex-col gap-4">
        <div><SectionTitle>{over ? "Who had a ticket" : "Who's coming"}</SectionTitle><p className="mt-1 text-base text-muted-foreground">{coming ? [`${n(coming, "person").replace("persons", "people")} with a ticket`, e.waiverUrl && forms ? `${n(forms, "waiver")} not yet signed` : "", blank ? `${n(blank, "ticket")} without a guest name` : "", waiting ? `${n(waiting, "person").replace("persons", "people")} registered but ${waiting === 1 ? "hasn't" : "haven't"} paid` : ""].filter(Boolean).join(". ") + "." : "Guests will appear here as they register and pay."}</p></div>
        <p><Link className={buttonClasses({ variant: "outline", size: "lg" })} href={`/admin/clubs/events/${e.slug}/door`}>Guest list</Link></p>
        {isLive && !over && b.live ? <div className="flex flex-col gap-2"><p className="text-base font-medium">Ticket link for all clubs</p><p className="text-base text-muted-foreground">Supporters select their club from a list, and their purchase is credited to that club.</p><CopyText text={ticketPage(e.slug)} single /></div> : null}
      </section> : null}
      {b.owed.length ? <section className="flex flex-col gap-3"><Notice tone="warning">These supporters purchased from a cancelled page and haven&apos;t been refunded yet. Once you refund them in Givebutter, they&apos;ll be removed from this list.</Notice><Rows>{b.owed.map((o) => <Row key={o.id} title={o.buyer} text={o.club} side={dollars(o.cents)} />)}</Rows></section> : null}

      {isLive ? <section className="flex flex-wrap items-start gap-3 border-t border-border pt-6">
        {days <= 0 ? <ActionForm action={close.bind(null, e.id, "ended")} confirm="Finish this fundraiser? Every club's page will close and stop accepting payments."><SubmitButton pending="Closing pages…">Finish the fundraiser</SubmitButton></ActionForm> : null}
        <ActionForm action={close.bind(null, e.id, "cancelled")} confirm={`Cancel ${e.title}? Every club's page will close, and we'll email their leaders. You'll need to refund ${n(b.sold, "ticket")} in Givebutter. This can't be undone.`}><SubmitButton variant="ghost" pending="Cancelling…">Cancel the fundraiser</SubmitButton></ActionForm>
      </section> : e.status === "ended" || e.status === "cancelled" ? b.clubs.some((c) => c.f.status === "published" || c.f.status === "approved") ? <ActionForm className="items-start" action={close.bind(null, e.id, e.status)}><Notice tone="warning">Some club pages are still open.</Notice><SubmitButton pending="Closing pages…">Close remaining pages</SubmitButton></ActionForm> : null : null}
    </DashboardPage>
  );
}
