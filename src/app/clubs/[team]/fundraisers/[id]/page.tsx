import Link from "next/link";
import { buttonClasses, DashboardHeader, DashboardPage, Figures, Input, Notice, Row, Rows, SectionTitle, StatusBadge, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { causePhrase, clock, dollars, isEditable, KIND_LABEL, longDate, STATUS_LABEL, type Kind, type Status } from "@/lib/clubs/domain";
import { whenText } from "@/lib/clubs/commit";
import { progress } from "@/lib/clubs/follow-up";
import { eventSteps } from "@/lib/clubs/event-rules";
import { today } from "@/lib/clubs/records";
import { fundraiserState } from "@/lib/clubs/reminders";
import type { FormState } from "@/lib/clubs/form";
import { advisorChecks, BLOCKED, getProfile, problemsWith, schoolBlock, summary } from "@/lib/clubs/fundraisers";
import { BRIDGE_URL, publicPage, SITE_URL } from "@/lib/urls";
import { approveAsAdvisor, close, goLive, newChaperone, requestCost, savePerson, askedSchool, schoolSaidYes, sendForReview, takeBack } from "../actions";
import { remindAdvisor } from "../../actions";
import { loadFundraiser } from "../load";
import { CopyText } from "./share/ShareTools";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fundraiser" };

const COST = { requested: "We're looking at it", approved: "Approved", paid: "Paid", declined: "Not approved" } as Record<string, string>;

export default async function FundraiserHome({ params }: { params: Promise<{ team: string; id: string }> }) {
  const { me, f, base } = await loadFundraiser(params);
  const { money, sold, unfulfilled } = summary(f);
  const [missing, profile] = await Promise.all([isEditable(f.status) ? problemsWith(f) : [], getProfile(f.teamId)]);
  const live = f.status === "published", over = f.status === "ended" || f.status === "cancelled";
  const run = (action: (team: string, id: string) => Promise<FormState>) => action.bind(null, f.teamId, f.id) as (state: FormState, form: FormData) => Promise<FormState>;
  const block = !over && !live ? schoolBlock(profile, f) : null;
  const waiting = f.status === "in_review" || f.status === "approved";
  const shared = !!f.sharedEventId, state = fundraiserState(f);
  const highSchool = profile?.schoolType === "high-school", named = highSchool ? !!profile?.advisorEmail : !!f.chaperonePhone, unnamed = shared && !named && !over, due = f.advisorBy ? longDate(f.advisorBy) : "";
  const asksAdvisor = me.as === "advisor" && advisorChecks(profile) && waiting;

  const person = <ActionForm className="gap-5" action={savePerson.bind(null, f.teamId, f.id)}>
    <div className="grid gap-5 sm:grid-cols-3"><Input label="Name" name="personName" required maxLength={120} defaultValue={(highSchool ? profile?.advisorName : f.chaperoneName) ?? ""} />{highSchool ? <Input label="School email" name="personEmail" type="email" required maxLength={200} defaultValue={profile?.advisorEmail ?? ""} /> : null}<Input label="Phone" name="personPhone" type="tel" required maxLength={40} defaultValue={f.chaperonePhone ?? ""} hint="So we can reach them that day" /></div>
    <div><SubmitButton pending="Saving…">{highSchool ? "Save and ask them" : "Save"}</SubmitButton></div>
  </ActionForm>;
  return (
    <DashboardPage width="lg">
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={`/clubs/${f.teamId}`}>{f.teamName}</Link></p>
      <DashboardHeader title={f.title} description={[KIND_LABEL[f.kind as Kind], f.eventDate && (f.kind === "donation" ? `Until ${longDate(f.eventDate)}` : longDate(f.eventDate)), f.startTime && clock(f.startTime)].filter(Boolean).join(" · ")} actions={<StatusBadge status={live && f.pausedAt ? "Paused" : shared && f.status === "approved" && block ? block === "school" ? "Waiting on your school" : named ? "Waiting on advisor" : "You're in" : STATUS_LABEL[f.status as Status]} />} />

      {asksAdvisor ? <section aria-label="Your approval" className="rounded-3xl bg-muted p-6 sm:p-9">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{f.advisorOkAt ? "You approved this fundraiser" : "Is this okay with your school?"}</h2>
        <p className="mt-3 max-w-[60ch] text-lg leading-relaxed text-muted-foreground">{f.advisorOkAt ? "If the club changes anything, we'll ask you again." : `Check the date, place, prices and ${shared ? "chaperone" : "wording"}${shared ? " below" : " in the preview"}. ${shared ? "Tickets go on sale as soon as you approve." : "It can't go live until you approve it."} If something needs to change, tell your club.`}</p>
        <div className="mt-6 flex flex-wrap items-start gap-3">
          {f.advisorOkAt || !f.submittedAt ? null : <ActionForm action={approveAsAdvisor.bind(null, f.teamId, f.id, f.submittedAt.toISOString()) as unknown as (state: FormState, form: FormData) => Promise<FormState>}><SubmitButton size="lg" pending="Saving…">Approve this fundraiser</SubmitButton></ActionForm>}
          <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/preview`}>Preview</Link>
        </div>
      </section> : <section aria-label="Next step" className="rounded-3xl bg-muted p-6 sm:p-9">
        {isEditable(f.status) ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{f.reviewNote ? "One thing to change" : missing.length ? "Almost ready" : "Ready to send"}</h2>
          {f.reviewNote ? <p className="mt-3 max-w-[60ch] whitespace-pre-line text-lg leading-relaxed">{f.reviewNote}</p> : null}
          {missing.length ? <ul className="mt-4 flex list-disc flex-col gap-1.5 pl-5 text-base">{missing.map((m) => <li key={m.field + m.message}>{m.message}</li>)}</ul> : <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">Look at the preview, then send it to us. We usually answer within two days. Nobody can see or pay for it yet.</p>}
          {me.canEdit ? <div className="mt-6 flex flex-wrap items-start gap-3">
            {missing.length ? <Link className={buttonClasses({ size: "lg" })} href={`${base}/edit`}>Fill it in</Link> : <ActionForm action={run(sendForReview)}><SubmitButton size="lg" pending="Sending…">Send for review</SubmitButton></ActionForm>}
            <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/preview`}>Preview</Link>
            {missing.length ? null : <Link className={buttonClasses({ size: "lg", variant: "ghost" })} href={`${base}/edit`}>Edit</Link>}
          </div> : null}
        </> : null}
        {f.status === "in_review" ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">We&apos;re looking it over</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">We&apos;ll email your club&apos;s leaders, usually within two days.{block === "advisor" ? " Your advisor needs to approve it too, so ask them now and you won't have to wait later." : ""}</p>
          <div className="mt-6 flex flex-wrap items-start gap-3"><Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/preview`}>Preview</Link>{me.canEdit ? <ActionForm action={run(takeBack)}><SubmitButton size="lg" variant="ghost" pending="One moment…">Take it back to edit</SubmitButton></ActionForm> : null}</div>
        </> : null}
        {f.status === "approved" ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{unnamed && highSchool ? "You're in. Add your advisor next." : block === "advisor" ? shared ? "You're in. Your advisor is next." : "We said yes. Your advisor is next." : block ? shared ? "You're in. Your school is next." : "We said yes. Your school is next." : "You're approved. Go live."}</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{unnamed && highSchool ? `We need their name by ${due}. Not sure who to ask? Reply to any of our emails and we'll help.` : block === "advisor" ? shared ? "Your page opens by itself as soon as your advisor approves. We'll email you when it does." : "As soon as your advisor approves it, you can publish. We'll email you when they do." : block === "stopped" ? "Your advisor asked us to stop, so this can't go live yet. Talk to them first." : block ? shared ? "Once your school approves, you can open your page." : "Once your school says yes to online payments, you can publish." : "Publishing opens your page to everyone and starts taking payments. Details and prices can't change after that."}</p>
          {f.publishError ? <div className="mt-4"><Notice tone="warning">The last try stopped partway. Nothing was lost. Publishing again picks up where it left off.</Notice></div> : null}
          {me.canEdit ? <div className="mt-6 flex flex-wrap items-start gap-3">
            {block === "school" ? shared ? <><ActionForm action={run(schoolSaidYes)}><SubmitButton size="lg" pending="Saving…">Our school approved</SubmitButton></ActionForm>{profile?.schoolPermission === "not-asked" ? <ActionForm action={run(askedSchool)}><SubmitButton size="lg" variant="outline" pending="Saving…">We&apos;ve asked</SubmitButton></ActionForm> : null}</> : <Link className={buttonClasses({ size: "lg" })} href={`/clubs/${f.teamId}/setup`}>Confirm your school said yes</Link> : block ? null : <ActionForm action={run(goLive)}><SubmitButton size="lg" pending="Publishing…">Publish</SubmitButton></ActionForm>}
            <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/preview`}>Preview</Link>
          </div> : null}
        </> : null}
        {live ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{f.pausedAt ? "Paused" : me.canEdit ? "Your page is live" : "The page is live"}</h2>
          {f.pausedAt ? <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">The club&apos;s advisor asked us to stop, so nobody can pay right now. It opens again when the advisor says yes.</p> : null}
          {shared ? <><p className="mt-4 text-4xl font-semibold tracking-tight">{progress(state)}</p><p className="mt-2 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{state.event!.sold >= state.event!.goal ? "You did it. You can keep selling." : "Text ten people today. Asking someone yourself works better than a post."}</p></> : null}
          <p className="mt-3 break-all text-lg"><a className={textLink} href={publicPage(f.slug!)} target="_blank" rel="noopener noreferrer">{publicPage(f.slug!).replace(/^https?:\/\//, "")}</a></p>
          <div className="mt-6 flex flex-wrap items-start gap-3">
            <Link className={buttonClasses({ size: "lg" })} href={`${base}/share`}>Posters and captions</Link>
            {f.kind !== "donation" ? <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/orders`}>{f.kind === "ticketed" ? "Guest list" : unfulfilled ? `Orders (${unfulfilled} to hand out)` : "Orders"}</Link> : null}
          </div>
        </> : null}
        {over ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{f.status === "ended" ? `${dollars(money.collected)} raised. Thank you.` : "This was cancelled"}</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{f.status === "ended" ? `Every dollar after costs ${causePhrase(f.projectName)}. We'll keep this page up to date as the money reaches the bank.` : money.collected ? "The page is closed. We'll refund everyone who paid." : "The page is closed, and nobody was charged."}</p>
          {f.payments.length && f.kind !== "donation" ? <Link className={`${buttonClasses({ size: "lg", variant: "outline" })} mt-6`} href={`${base}/orders`}>{f.kind === "ticketed" ? "Guest list" : "Orders"}</Link> : null}
        </> : null}
      </section>}

      {me.canEdit && unnamed ? <section className="flex flex-col gap-4"><div><SectionTitle>{highSchool ? "Your advisor" : "Who's leading your group?"}</SectionTitle><p className="mt-1 max-w-[60ch] text-base text-muted-foreground">{highSchool ? `They approve your page and come with your group. If another adult is coming instead, you can change that after. Due ${due}.` : `One person who stays the whole time. Due ${due}.`}</p></div>{person}</section> : null}

      {shared && f.status !== "cancelled" && !asksAdvisor ? <section className="flex flex-col gap-3"><SectionTitle>Things to do</SectionTitle><Rows>{eventSteps(state, { highSchool, named, block }, today()).map((s, i, all) => <Row key={s.title} title={s.title} text={s.text} side={s.done ? "Done" : i === all.findIndex((x) => !x.done) ? <strong className="font-medium text-foreground">Next</strong> : ""} />)}</Rows></section> : null}

      {me.canEdit && block === "school" && f.status !== "approved" ? <Notice tone="warning">Your school still has to say yes to online payments before this can go live. <Link className={textLink} href={`/clubs/${f.teamId}/setup`}>Update it here</Link> when it does.</Notice> : null}
      {me.as !== "advisor" && block === "stopped" ? <Notice tone="warning">{BLOCKED.stopped}</Notice> : null}
      {me.canEdit && block === "school" && waiting ? <section className="flex flex-col gap-4">
        <div><SectionTitle>Ask your school</SectionTitle><p className="mt-1 max-w-[60ch] text-base text-muted-foreground">Your advisor or student activities office can say yes. An email back is enough.</p></div>
        <CopyText label="Message to send" text={`Hi! ${f.teamName} would like to run ${f.title}${f.eventDate ? ` ${whenText(f.kind, f.eventDate)}` : ""} for a nonprofit project. Every payment is online, straight to Omelora, so students never handle cash and nothing goes through a school or personal account. Is that okay with you?\n\nHow it works: ${SITE_URL}/advisors\nWho holds the money: ${SITE_URL}/fiscal-sponsorship`} />
      </section> : null}
      {me.canEdit && block === "advisor" && waiting && !unnamed ? <section className="flex flex-col gap-4">
        <div><SectionTitle>Ask your advisor</SectionTitle><p className="mt-1 max-w-[60ch] text-base text-muted-foreground">In person is quickest. They sign in with {profile?.advisorEmail ?? "their email"} and tap Approve. {shared ? null : <Link className={textLink} href={`/clubs/${f.teamId}/setup`}>Wrong address?</Link>}</p></div>
        <CopyText label="Message to send" text={`Hi${profile?.advisorName ? ` ${profile.advisorName}` : ""}! ${f.teamName} wants to run ${f.title}${f.eventDate ? ` ${whenText(f.kind, f.eventDate)}` : ""}. People pay online, so students never handle money. It can't go live until you approve it, and it takes about a minute: ${BRIDGE_URL}/clubs/${f.teamId}/fundraisers/${f.id}\n\nHow it works, for advisors: ${SITE_URL}/advisors`} />
        <ActionForm className="items-start" action={async () => { "use server"; return remindAdvisor(f.teamId, f.id, f.title); }}><SubmitButton variant="outline" pending="Sending…">Email them again</SubmitButton></ActionForm>
        {shared ? <details><summary className="cursor-pointer text-base font-medium text-link">Wrong person or address?</summary><div className="mt-4">{person}</div></details> : null}
      </section> : null}

      {f.publishedAt ? <section className="flex flex-col gap-5">
        <SectionTitle>Money</SectionTitle>
        <Figures items={[{ label: `Collected of ${dollars(f.goalCents)}`, value: dollars(money.collected) }, { label: "Payment fees", value: dollars(money.fees) }, { label: "Hack Club's 7%", value: dollars(money.sponsor) }, { label: "Event costs", value: dollars(money.costs) }, { label: "To the project", value: dollars(money.net) }, { label: "In the bank", value: dollars(money.settled) }]} />
        <p className="text-base text-muted-foreground">Only confirmed online payments count here. Hack Club holds our money and keeps 7%. We work that out from what&apos;s left after payment fees, so it can be a few cents off. What&apos;s in the bank is before that 7%.{money.refunds ? ` ${dollars(money.refunds)} was refunded.` : ""}</p>
      </section> : null}

      {f.items.length ? <section className="flex flex-col gap-3"><SectionTitle>{f.kind === "ticketed" ? "Tickets" : "Items"}</SectionTitle><Rows>{f.items.map((i) => <Row key={i.id} title={i.name} text={dollars(i.priceCents)} side={f.publishedAt ? `${sold.get(i.id) ?? 0}${i.quantity ? ` of ${i.quantity}` : ""} sold` : i.quantity ? `${i.quantity} available` : "No limit"} />)}</Rows></section> : null}

      {shared ? <section className="flex flex-col gap-4">
        <SectionTitle>The plan</SectionTitle>
        <Rows>
          <Row title="Where" text={f.location} side={f.startTime ? `${clock(f.startTime)}${f.endTime ? ` to ${clock(f.endTime)}` : ""}` : null} />
          {f.chaperoneName ? <Row title="Who's with your group" text={f.chaperonePhone} side={f.chaperoneName} /> : null}
          <Row title="What the venue charges" text="We pay it. It comes out of your total by itself." side={`${dollars(f.unitCostCents)} a ticket`} />
        </Rows>
        {me.canEdit && !over && f.chaperoneName ? <details><summary className="cursor-pointer text-base font-medium text-link">Change who&apos;s with your group</summary>
          <ActionForm className="mt-5" action={newChaperone.bind(null, f.teamId, f.id)}>
            <div className="grid gap-5 sm:grid-cols-2"><Input label="Name" name="chaperoneName" required maxLength={120} defaultValue={f.chaperoneName ?? ""} /><Input label="Phone" name="chaperonePhone" type="tel" required maxLength={40} defaultValue={f.chaperonePhone ?? ""} hint="Only we, your leaders and your advisor see this." /></div>
            <div><SubmitButton variant="secondary">Save</SubmitButton></div>
          </ActionForm></details> : null}
      </section> : <section className="flex flex-col gap-4">
        <div><SectionTitle>Event costs</SectionTitle><p className="mt-1 max-w-[60ch] text-base text-muted-foreground">Need a venue deposit or supplies? Ask here before you book. If we approve it, we pay the venue ourselves, so nobody in your club has to.</p></div>
        {f.costs.length ? <Rows>{f.costs.map((c) => <Row key={c.id} title={c.label} text={c.note} side={`${dollars(c.amountCents)} · ${COST[c.status] ?? c.status}`} />)}</Rows> : null}
        {me.canEdit && !over ? <details><summary className="cursor-pointer text-base font-medium text-link">Ask about a cost</summary>
          <ActionForm className="mt-5" action={requestCost.bind(null, f.teamId, f.id)}>
            <div className="grid gap-5 sm:grid-cols-[1fr_140px]"><Input label="What's it for?" name="label" required maxLength={160} placeholder="Rink deposit, Lakeside Arena" /><Input label="Amount ($)" name="amount" required inputMode="decimal" /></div>
            <Input label="Link or details (optional)" name="note" maxLength={600} /><div><SubmitButton variant="secondary" pending="Sending…">Send request</SubmitButton></div>
          </ActionForm></details> : null}
      </section>}

      {me.canEdit && !over ? <section className="border-t border-border pt-6">
        {live && shared ? <p className="text-base text-muted-foreground">We close the page for you after the event.</p> : live ? <ActionForm className="items-start" confirm="Close this fundraiser? Nobody will be able to pay after this, and it can't be reopened." action={async () => { "use server"; return close(f.teamId, f.id, "ended"); }}><p className="text-base text-muted-foreground">All done? Closing stops new payments.</p><SubmitButton variant="outline" pending="Closing…">Close fundraiser</SubmitButton></ActionForm>
          : <ActionForm className="items-start" confirm={shared ? "Leave this event? Your spot goes to another club." : "Cancel this fundraiser? This can't be undone."} action={async () => { "use server"; return close(f.teamId, f.id, "cancelled"); }}><SubmitButton variant="ghost" pending="Cancelling…">{shared ? "Leave this event" : "Cancel this fundraiser"}</SubmitButton></ActionForm>}
      </section> : null}
    </DashboardPage>
  );
}
