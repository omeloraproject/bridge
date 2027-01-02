import { BRAND } from "@omelora/sunrise/brand";
import { Facts } from "@/components/clubs/Facts";
import Link from "next/link";
import { buttonClasses, DashboardHeader, DashboardPage, Figures, Input, Notice, Row, Rows, SectionTitle, StatusBadge, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { causePhrase, clock, dollars, isEditable, KIND_LABEL, longDate, COST_LABEL, STATUS_LABEL, type Kind, type Status } from "@/lib/clubs/domain";
import { whenText } from "@/lib/clubs/commit";
import { progress } from "@/lib/clubs/follow-up";
import { eventSteps } from "@/lib/clubs/event-rules";
import { canSendPhotos } from "@/lib/clubs/photo-rules";
import { keptFor } from "@/lib/clubs/other-money";
import { whoSent } from "@/lib/clubs/photos";
import { withKept } from "@/lib/clubs/project-money";
import { today } from "@/lib/clubs/records";
import { fundraiserState } from "@/lib/clubs/reminders";
import type { FormState } from "@/lib/clubs/form";
import { advisorChecks, BLOCKED, getProfile, problemsWith, schoolBlock, summary } from "@/lib/clubs/fundraisers";
import { BRIDGE_URL, publicPage, SITE_URL } from "@/lib/urls";
import { approveAsAdvisor, close, goLive, newChaperone, requestCost, savePerson, askedSchool, schoolSaidYes, sendForReview, takeBack } from "../actions";
import { remindAdvisor } from "../../actions";
import { loadFundraiser } from "../load";
import { CopyText } from "@/components/clubs/CopyText";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fundraiser" };


export default async function FundraiserHome({ params }: { params: Promise<{ team: string; id: string }> }) {
  const { me, f, base } = await loadFundraiser(params);
  const { money: own, sold, unfulfilled } = summary(f), money = f.status === "cancelled" ? own : withKept(own, (await keptFor([f])).get(f.id) ?? 0);
  const [missing, profile, sent] = await Promise.all([isEditable(f.status) ? problemsWith(f) : [], getProfile(f.teamId), whoSent([f.id])]);
  const sharePhotos = me.canEdit && canSendPhotos(f, today()), photosLabel = sent.photos.has(f.id) ? "Add more photos" : "Share your photos";
  const live = f.status === "published", over = f.status === "ended" || f.status === "cancelled";
  const run = (action: (team: string, id: string) => Promise<FormState>) => action.bind(null, f.teamId, f.id) as (state: FormState, form: FormData) => Promise<FormState>;
  const block = !over && !live ? schoolBlock(profile, f) : null;
  const waiting = f.status === "in_review" || f.status === "approved";
  const passed = live && !!f.sharedEventId && !!f.eventDate && f.eventDate < today();
  const shared = !!f.sharedEventId, state = { ...fundraiserState(f), photosSent: sent.photos.has(f.id), feedbackSent: sent.feedback.has(f.id) };
  const highSchool = profile?.schoolType === "high-school", named = highSchool ? !!profile?.advisorEmail : !!f.chaperonePhone, unnamed = shared && !named && !over, due = f.advisorBy ? longDate(f.advisorBy) : "";
  const asksAdvisor = me.as === "advisor" && advisorChecks(profile) && waiting;

  const person = <ActionForm className="gap-5" action={savePerson.bind(null, f.teamId, f.id)}>
    <div className="grid gap-5 sm:grid-cols-3"><Input label="Name" name="personName" required maxLength={120} defaultValue={(highSchool ? profile?.advisorName : f.chaperoneName) ?? ""} />{highSchool ? <Input label="School email" name="personEmail" type="email" required maxLength={200} defaultValue={profile?.advisorEmail ?? ""} /> : null}<Input label="Phone" name="personPhone" type="tel" required maxLength={40} defaultValue={f.chaperonePhone ?? ""} hint="So we can reach them on the day of the event" /></div>
    <div><SubmitButton pending="Saving…">{highSchool ? "Save and request approval" : "Save"}</SubmitButton></div>
  </ActionForm>;
  return (
    <DashboardPage width="lg">
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={`/clubs/${f.teamId}`}>{f.teamName}</Link></p>
      <DashboardHeader title={f.title} description={<Facts items={[shared ? "Team Fundraiser" : KIND_LABEL[f.kind as Kind], f.eventDate && (f.kind === "donation" ? `Until ${longDate(f.eventDate)}` : longDate(f.eventDate)), f.startTime && clock(f.startTime)]} />} actions={<StatusBadge status={live && f.pausedAt ? "Paused" : shared && f.status === "approved" && block ? block === "school" ? "Awaiting school approval" : named ? "Awaiting advisor approval" : "Registered" : STATUS_LABEL[f.status as Status]} />} />

      {asksAdvisor ? <section aria-label="Your approval" className="rounded-3xl bg-muted p-6 sm:p-9">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{f.advisorOkAt ? "You approved this fundraiser" : "Your approval is needed"}</h2>
        <p className="mt-3 max-w-[60ch] text-lg leading-relaxed text-muted-foreground">{f.advisorOkAt ? "We'll ask for your approval again if the club makes any changes." : `Please review the date, location${shared ? " and prices below" : ", prices and wording in the preview"}. ${shared ? "Tickets will go on sale as soon as you approve." : "The fundraiser won't be published without your approval."} If anything needs to change, please let your club know.`}</p>
        <div className="mt-6 flex flex-wrap items-start gap-3">
          {f.advisorOkAt || !f.submittedAt ? null : <ActionForm action={approveAsAdvisor.bind(null, f.teamId, f.id, f.submittedAt.toISOString()) as unknown as (state: FormState, form: FormData) => Promise<FormState>}><SubmitButton size="lg" pending="Saving…">Approve this fundraiser</SubmitButton></ActionForm>}
          <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/preview`}>Preview</Link>
        </div>
      </section> : <section aria-label="Next step" className="rounded-3xl bg-muted p-6 sm:p-9">
        {isEditable(f.status) ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{f.reviewNote ? "One change requested" : missing.length ? "Almost ready" : "Ready to submit"}</h2>
          {f.reviewNote ? <p className="mt-3 max-w-[60ch] whitespace-pre-line text-lg leading-relaxed">{f.reviewNote}</p> : null}
          {missing.length ? <ul className="mt-4 flex list-disc flex-col gap-1.5 pl-5 text-base">{missing.map((m) => <li key={m.field + m.message}>{m.message}</li>)}</ul> : <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">Review the preview, then submit it to our team. We usually respond within two days, and your page stays private until it&apos;s published.</p>}
          {me.canEdit ? <div className="mt-6 flex flex-wrap items-start gap-3">
            {missing.length ? <Link className={buttonClasses({ size: "lg" })} href={`${base}/edit`}>Complete the details</Link> : <ActionForm action={run(sendForReview)}><SubmitButton size="lg" pending="Sending…">Submit for review</SubmitButton></ActionForm>}
            <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/preview`}>Preview</Link>
            {missing.length ? null : <Link className={buttonClasses({ size: "lg", variant: "ghost" })} href={`${base}/edit`}>Edit</Link>}
          </div> : null}
        </> : null}
        {f.status === "in_review" ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your fundraiser is under review</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">We&apos;ll email your club&apos;s leaders, usually within two days.{block === "advisor" ? " Your advisor also needs to approve it, so we recommend asking them now to avoid a delay." : ""}</p>
          <div className="mt-6 flex flex-wrap items-start gap-3"><Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/preview`}>Preview</Link>{me.canEdit ? <ActionForm action={run(takeBack)}><SubmitButton size="lg" variant="ghost" pending="One moment…">Withdraw and edit</SubmitButton></ActionForm> : null}</div>
        </> : null}
        {f.status === "approved" ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{unnamed && highSchool ? "Add your advisor" : block === "advisor" ? "Get advisor approval" : block ? "Get school approval" : "You're ready to publish"}</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{unnamed && highSchool ? `Your club is registered. Please add their details by ${due}. If you're not sure who to ask, reply to any of our emails and we'll be happy to help.` : block === "advisor" ? shared ? "Your club is registered. Your page will open automatically once your advisor approves, and we'll email you when it does." : "Our team has approved your fundraiser. You can publish once your advisor approves, and we'll email you when they do." : block === "stopped" ? "Your advisor has withdrawn approval, so this can't be published yet. Please speak with them first." : block ? shared ? "Your club is registered, and you can open your page once your school approves." : "Our team has approved your fundraiser, and you can publish once your school has approved online payments." : "Publishing makes your page public and opens it to payments. Details and prices can't be changed afterward."}</p>
          {f.publishError ? <div className="mt-4"><Notice tone="warning">The last attempt wasn&apos;t completed, but nothing was lost. Publishing again will continue from the same point.</Notice></div> : null}
          {me.canEdit ? <div className="mt-6 flex flex-wrap items-start gap-3">
            {block === "school" ? shared ? <><ActionForm action={run(schoolSaidYes)}><SubmitButton size="lg" pending="Saving…">Our school approved</SubmitButton></ActionForm>{profile?.schoolPermission === "not-asked" ? <ActionForm action={run(askedSchool)}><SubmitButton size="lg" variant="outline" pending="Saving…">We&apos;ve requested approval</SubmitButton></ActionForm> : null}</> : <Link className={buttonClasses({ size: "lg" })} href={`/clubs/${f.teamId}/setup`}>Confirm school approval</Link> : block ? null : <ActionForm action={run(goLive)}><SubmitButton size="lg" pending="Publishing…">Publish</SubmitButton></ActionForm>}
            <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/preview`}>Preview</Link>
          </div> : null}
        </> : null}
        {live ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{f.pausedAt ? "Paused" : passed ? "Thank you for coming" : "Your page is live"}</h2>
          {f.pausedAt ? <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">The club&apos;s advisor has withdrawn approval, so payments are paused. The page will reopen once the advisor approves it.</p> : null}
          {shared ? <><p className="mt-4 text-4xl font-semibold tracking-tight">{progress(state)}</p><p className="mt-2 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{passed ? sent.photos.has(f.id) ? "We've received your photos. We'll close your page and finalize your total." : sent.feedback.has(f.id) ? "Thank you for your feedback. We'd love to see your photos as well. We'll close your page and finalize your total." : "We'd love to see your photos and hear one thing you would change. We'll close your page and finalize your total." : state.event!.sold >= state.event!.goal ? "You've reached your goal, and you can keep selling." : "Start by texting ten people today. A personal message is more effective than a post."}</p></> : null}
          <p className="mt-3 break-all text-lg"><a className={textLink} href={publicPage(f.slug!)} target="_blank" rel="noopener noreferrer">{publicPage(f.slug!).replace(/^https?:\/\//, "")}</a></p>
          <div className="mt-6 flex flex-wrap items-start gap-3">
            {passed && sharePhotos ? <Link className={buttonClasses({ size: "lg", variant: sent.photos.has(f.id) ? "outline" : undefined })} href={`${base}/photos`}>{photosLabel}</Link> : null}
            {passed ? null : <Link className={buttonClasses({ size: "lg" })} href={`${base}/share`}>Posters and captions</Link>}
            {f.kind !== "donation" ? <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/orders`}>{f.kind === "ticketed" ? "Guest list" : unfulfilled ? `Orders (${unfulfilled} to fulfill)` : "Orders"}</Link> : null}
            {sharePhotos && !passed ? <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/photos`}>{photosLabel}</Link> : null}
          </div>
        </> : null}
        {over ? <>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{f.status === "ended" ? `${dollars(money.collected)} raised` : "This fundraiser was cancelled"}</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{f.status === "ended" ? `Thank you for all of your work. Every dollar after costs ${causePhrase(f.projectName)}. We'll update this page as funds reach the bank.` : money.collected ? "The page is closed, and everyone who paid will be refunded in full." : "The page is closed, and no payments were collected."}</p>
          <div className="mt-6 flex flex-wrap items-start gap-3 empty:hidden">
            {sharePhotos ? <Link className={buttonClasses({ size: "lg", variant: sent.photos.has(f.id) ? "outline" : undefined })} href={`${base}/photos`}>{photosLabel}</Link> : null}
            {f.payments.length && f.kind !== "donation" ? <Link className={buttonClasses({ size: "lg", variant: "outline" })} href={`${base}/orders`}>{f.kind === "ticketed" ? "Guest list" : "Orders"}</Link> : null}
          </div>
        </> : null}
      </section>}

      {me.canEdit && unnamed ? <section className="flex flex-col gap-4"><div><SectionTitle>{highSchool ? "Your advisor" : "Your group lead"}</SectionTitle><p className="mt-1 max-w-[60ch] text-base text-muted-foreground">{highSchool ? `Your advisor approves your page and attends with your group. If another adult will attend instead, you can change this later. Due ${due}.` : `Choose one person who will be present for the entire event. Due ${due}.`}</p></div>{person}</section> : null}

      {shared && f.status !== "cancelled" && !asksAdvisor ? <section className="flex flex-col gap-3"><SectionTitle>Your checklist</SectionTitle><Rows>{eventSteps(state, { highSchool, named, block }, today()).map((s, i, all) => <Row key={s.title} title={s.title} text={s.text} side={s.done ? s.side ?? "Done" : i === all.findIndex((x) => !x.done) ? <strong className="font-medium text-foreground">Next</strong> : ""} />)}</Rows></section> : null}

      {me.canEdit && block === "school" && f.status !== "approved" ? <Notice tone="warning">Your school needs to approve online payments before this can be published. <Link className={textLink} href={`/clubs/${f.teamId}/setup`}>Update your club details</Link> once it has.</Notice> : null}
      {me.as !== "advisor" && block === "stopped" ? <Notice tone="warning">{BLOCKED.stopped}</Notice> : null}
      {me.canEdit && block === "school" && waiting ? <section className="flex flex-col gap-4">
        <div><SectionTitle>Request school approval</SectionTitle><p className="mt-1 max-w-[60ch] text-base text-muted-foreground">Your advisor or student activities office can provide approval, and a reply by email is sufficient.</p></div>
        <CopyText label="Message to send" text={`Hi! ${f.teamName} would like to run ${f.title}${f.eventDate ? ` ${whenText(f.kind, f.eventDate)}` : ""} in support of an education project led by ${BRAND.name}, a youth-led organization fiscally sponsored by The Hack Foundation, a registered 501(c)(3) nonprofit. All payments are made online and go directly to ${BRAND.name}, so students never handle cash and no funds pass through a school or personal account. Would you be able to approve this?\n\nMore information for schools: ${SITE_URL}/advisors\nFiscal sponsorship: ${SITE_URL}/fiscal-sponsorship`} />
      </section> : null}
      {me.canEdit && block === "advisor" && waiting && !unnamed ? <section className="flex flex-col gap-4">
        <div><SectionTitle>Request advisor approval</SectionTitle><p className="mt-1 max-w-[60ch] text-base text-muted-foreground">Asking in person is often quickest. Your advisor can sign in with {profile?.advisorEmail ?? "their email"} and select Approve. {shared ? null : <Link className={textLink} href={`/clubs/${f.teamId}/setup`}>Need to correct the address?</Link>}</p></div>
        <CopyText label="Message to send" text={`Hi${profile?.advisorName ? ` ${profile.advisorName}` : ""}! ${f.teamName} would like to run ${f.title}${f.eventDate ? ` ${whenText(f.kind, f.eventDate)}` : ""}. All payments are made online, so students never handle funds. The fundraiser needs your approval before it can be published, which takes about a minute: ${BRIDGE_URL}/clubs/${f.teamId}/fundraisers/${f.id}\n\nOur guide for advisors: ${SITE_URL}/advisors`} />
        <ActionForm className="items-start" action={async () => { "use server"; return remindAdvisor(f.teamId, f.id, f.title); }}><SubmitButton variant="outline" pending="Sending…">Send a reminder</SubmitButton></ActionForm>
        {shared ? <details><summary className="cursor-pointer text-base font-medium text-link">Need to change your advisor?</summary><div className="mt-4">{person}</div></details> : null}
      </section> : null}

      {/* A cancelled page's money goes back to its buyers, so none of it was raised. */}
      {f.publishedAt && f.status !== "cancelled" ? <section className="flex flex-col gap-5">
        <SectionTitle>Money</SectionTitle>
        <Figures items={[{ label: `Collected of ${dollars(f.goalCents)}`, value: dollars(money.collected) }, { label: "Payment processing fees", value: dollars(money.fees) }, { label: "Fiscal sponsor fee (7%)", value: dollars(money.sponsor) }, { label: "Event costs", value: dollars(money.costs) }, { label: "To the project", value: dollars(money.net) }, { label: "Deposited", value: dollars(money.settled) }]} />
        <p className="text-base text-muted-foreground">These figures include confirmed online payments only. Our fiscal sponsor, The Hack Foundation, retains 7% of the funds raised. We estimate that fee after payment processing fees, so it may differ by a few cents. The deposited amount is shown before the 7% fee.{money.refunds ? ` ${dollars(money.refunds)} has been refunded.` : ""}</p>
      </section> : null}

      {f.items.length ? <section className="flex flex-col gap-3"><SectionTitle>{f.kind === "ticketed" ? "Tickets" : "Items"}</SectionTitle><Rows>{f.items.map((i) => <Row key={i.id} title={i.name} text={dollars(i.priceCents)} side={f.publishedAt ? `${sold.get(i.id) ?? 0}${i.quantity ? ` of ${i.quantity}` : ""} sold` : i.quantity ? `${i.quantity} available` : "No limit"} />)}</Rows></section> : null}

      {shared ? <section className="flex flex-col gap-4">
        <SectionTitle>The plan</SectionTitle>
        <Rows>
          <Row title="Where" text={f.location} side={f.startTime ? `${clock(f.startTime)}${f.endTime ? ` to ${clock(f.endTime)}` : ""}` : null} />
          {f.chaperoneName ? <Row title={f.chaperoneName === profile?.advisorName ? "Advisor" : "Group lead"} text={f.chaperonePhone} side={f.chaperoneName} /> : null}
          <Row title="Venue cost" text="We pay this directly, and it's deducted from your total automatically." side={`${dollars(f.unitCostCents)} per ticket`} />
        </Rows>
        {me.canEdit && !over && f.chaperoneName ? <details><summary className="cursor-pointer text-base font-medium text-link">{highSchool ? "Change who's attending" : "Change your group lead"}</summary>
          <ActionForm className="mt-5" action={newChaperone.bind(null, f.teamId, f.id)}>
            <div className="grid gap-5 sm:grid-cols-2"><Input label="Name" name="chaperoneName" required maxLength={120} defaultValue={f.chaperoneName ?? ""} /><Input label="Phone" name="chaperonePhone" type="tel" required maxLength={40} defaultValue={f.chaperonePhone ?? ""} hint="Visible only to our team, your club's leaders and your advisor." /></div>
            <div><SubmitButton variant="secondary">Save</SubmitButton></div>
          </ActionForm></details> : null}
      </section> : <section className="flex flex-col gap-4">
        <div><SectionTitle>Event costs</SectionTitle><p className="mt-1 max-w-[60ch] text-base text-muted-foreground">If you need a venue deposit or supplies, please submit a request before booking. When we approve an expense, we pay for it directly so that no one in your club has to cover the cost.</p></div>
        {f.costs.length ? <Rows>{f.costs.map((c) => <Row key={c.id} title={c.label} text={c.note} side={<Facts items={[dollars(c.amountCents), COST_LABEL[c.status]]} />} />)}</Rows> : null}
        {me.canEdit && !over ? <details><summary className="cursor-pointer text-base font-medium text-link">Request an expense</summary>
          <ActionForm className="mt-5" action={requestCost.bind(null, f.teamId, f.id)}>
            <div className="grid gap-5 sm:grid-cols-[1fr_140px]"><Input label="What is this expense for?" name="label" required maxLength={160} placeholder="Rink deposit, Lakeside Arena" /><Input label="Amount ($)" name="amount" required inputMode="decimal" /></div>
            <Input label="Link or details (optional)" name="note" maxLength={600} /><div><SubmitButton variant="secondary" pending="Sending…">Send request</SubmitButton></div>
          </ActionForm></details> : null}
      </section>}

      {me.canEdit && !over ? <section className="border-t border-border pt-6">
        {live && shared ? <p className="text-base text-muted-foreground">We&apos;ll close the page for you after the event.</p> : live ? <ActionForm className="items-start" confirm="Close this fundraiser? It will stop accepting payments and can't be reopened." action={async () => { "use server"; return close(f.teamId, f.id, "ended"); }}><p className="text-base text-muted-foreground">Once your fundraiser is complete, close it to stop new payments.</p><SubmitButton variant="outline" pending="Closing…">Close fundraiser</SubmitButton></ActionForm>
          : <ActionForm className="items-start" confirm={shared ? "Leave this event? Your spot will be offered to another club." : "Cancel this fundraiser? This can't be undone."} action={async () => { "use server"; return close(f.teamId, f.id, "cancelled"); }}><SubmitButton variant="ghost" pending="Cancelling…">{shared ? "Leave this event" : "Cancel this fundraiser"}</SubmitButton></ActionForm>}
      </section> : null}
    </DashboardPage>
  );
}
