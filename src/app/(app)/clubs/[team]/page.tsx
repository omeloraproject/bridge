import { Facts } from "@/components/clubs/Facts";
import Link from "next/link";
import { BRAND, buttonClasses, DashboardHeader, DashboardPage, Figures, Notice, ProgressBar, Row, Rows, SectionTitle, StatusBadge, textLink } from "@omelora/sunrise";
import { GroupChat } from "@/components/clubs/GroupChat";
import { StaffSummary } from "@/components/clubs/StaffSummary";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { leadersOf, requireClub } from "@/lib/clubs/access";
import { costsOf, dollars, KIND_LABEL, longDate, moneyFor, nextStep, shortDate, STATUS_LABEL, type Kind, type Status, type StepKey } from "@/lib/clubs/domain";
import { advisorChecks, schoolBlock, summary, workspace } from "@/lib/clubs/fundraisers";
import { olderPagesOf, openProjects, today } from "@/lib/clubs/records";
import { commitment, daysFor, whenText } from "@/lib/clubs/commit";
import { eventSteps } from "@/lib/clubs/event-rules";
import { findEvent, firstEvent, joinable } from "@/lib/clubs/events";
import { progress } from "@/lib/clubs/follow-up";
import { advise, askEachTime, join, setReminders } from "./actions";
import { getProfile } from "@/lib/clubs/fundraisers";
import { fundraiserState, remindersOff } from "@/lib/clubs/reminders";
import { planOf } from "@/lib/clubs/registration";
import { keptFor } from "@/lib/clubs/other-money";
import { whoSent } from "@/lib/clubs/photos";
import { withKept } from "@/lib/clubs/project-money";
import { FUNDRAISE_URL, groupChat, publicPage, SITE_URL } from "@/lib/urls";

export const dynamic = "force-dynamic";

const STEP: Record<StepKey, { title: string; text: string; button: string; to: (team: string, f?: string) => string }> = {
  activate: { title: "Set up your club", text: "Share a few details about your school so we can recommend fundraisers that are a good fit. It takes about two minutes.", button: "Set up your club", to: (t) => `/clubs/${t}/setup` },
  event: { title: "Join our next event", text: "We book the venue and create your ticket page, and your club brings its members, friends and family.", button: "View the event", to: (t) => `/clubs/${t}/fundraisers/new` },
  join: { title: "Join the next project", text: "Your club is already registered, so there's nothing else to complete.", button: "View the project", to: (t) => `/clubs/${t}/projects` },
  choose: { title: "Choose your fundraiser", text: "Answer a few questions and we'll recommend fundraisers that suit your school, audience and schedule.", button: "Find a fundraiser", to: (t) => `/clubs/${t}/fundraisers/new` },
  finish: { title: "Finish your draft", text: "Your page is underway. Review the details and submit it to confirm your club's spot.", button: "Continue", to: (t, f) => `/clubs/${t}/fundraisers/${f}/edit` },
  review: { title: "Your fundraiser is under review", text: "We'll email you, usually within two days. In the meantime, you can share the date with your members.", button: "Review your page", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  changes: { title: "One change requested", text: "We left a note on your fundraiser. Please make the update and resubmit it.", button: "View the note", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  advisor: { title: "Get advisor approval", text: "Our team has approved your fundraiser, and your advisor needs to approve it before it can be published. We recommend asking in person, and we've prepared a message you can send.", button: "Ask your advisor", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  school: { title: "Get school approval", text: "Our team has approved your fundraiser, and your school needs to approve online payments before you can publish. We've prepared a message you can send.", button: "Ask your school", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  publish: { title: "You're ready to publish", text: "Take a final look, then publish. Your page and posters will be available right away.", button: "Publish fundraiser", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  share: { title: "Spread the word", text: "Your page is live, and your posters, graphics and captions are ready to use.", button: "Share fundraiser", to: (t, f) => `/clubs/${t}/fundraisers/${f}/share` },
  handout: { title: "Finish fulfilling orders", text: "Some orders haven't been marked as fulfilled yet.", button: "Open the order list", to: (t, f) => `/clubs/${t}/fundraisers/${f}/orders` },
  thanks: { title: "Thank you for joining us", text: "We'll close your page and finalize your total. We'd love to see your photos from the event, and it takes about a minute to share them.", button: "Share your photos", to: (t, f) => `/clubs/${t}/fundraisers/${f}/photos` },
  close: { title: "Close your fundraiser", text: "Your fundraiser has ended. Close the page to stop new payments.", button: "Close fundraiser", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  again: { title: "Ready for another fundraiser?", text: "Your club is all set to start planning the next one.", button: "Start another", to: (t) => `/clubs/${t}/fundraisers/new` },
};

export default async function ClubPage({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Promise<{ join?: string }> }) {
  const [{ team }, query] = await Promise.all([params, searchParams]);
  const me = await requireClub(team);
  const [{ activated, fundraisers, participations }, open, leaders, profile, events] = await Promise.all([workspace(team), openProjects(), leadersOf(team), getProfile(team), joinable(team)]);
  const event = profile?.advisorDecision === "no" ? undefined : activated ? events[0] : await firstEvent(team) ?? undefined;
  // Clubs still setting up can see what they could join next.
  const upcoming = profile?.advisorDecision === "no" ? undefined : event ?? events[0];
  // Signed up for an event, but we don't know who's coming with them yet.
  const unnamed = fundraisers.find((f) => f.sharedEventId && f.status === "approved" && profile?.schoolType === "high-school" && !profile.advisorEmail);
  const highSchool = profile?.schoolType === "high-school", going = fundraisers.find((f) => f.sharedEventId && (f.status === "approved" || f.status === "published"));
  const answer = profile?.advisorDecision, sent = await whoSent(fundraisers.map((f) => f.id));
  const older = await olderPagesOf(team, fundraisers.map((f) => f.airtableId));
  const paused = fundraisers.some((f) => f.status === "published" && f.pausedAt);
  const joined = new Set(participations.map((p) => p.project.id));
  const step = nextStep({
    activated, openProject: open.length > 0, inOpenProject: open.some((p) => joined.has(p.id)), today: today(), event: !!event,
    fundraisers: fundraisers.map((f) => ({ id: f.id, status: f.status, shared: !!f.sharedEventId, eventDate: f.eventDate, orderDeadline: f.orderDeadline, unfulfilled: f.kind === "product" ? summary(f).unfulfilled : 0, needs: ({ advisor: "advisor", school: "school", stopped: "advisor" } as const)[schoolBlock(profile, f) ?? ("" as "advisor")] })),
  });
  const { button, title, text, to } = step.key === "event" && event ? { ...STEP.event, title: `Join ${event.title}`, text: `${longDate(event.eventDate)} at ${event.location}. We book the venue and create your ticket page, and your club sells tickets to members, friends and family. Join by ${longDate(event.joinBy)}.`, to: () => `/clubs/${team}/events/${event.slug}` } : step.key === "thanks" && sent.feedback.has(step.fundraiserId!) && !sent.photos.has(step.fundraiserId!) ? { ...STEP.thanks, text: "Thank you for your feedback. We'd love to see your photos as well. We'll close your page and finalize your total." } : step.key === "thanks" && sent.photos.has(step.fundraiserId!) ? { ...STEP.thanks, text: "We've received your photos. We'll close your page and finalize your total.", button: "View your results", to: () => `/clubs/${team}/fundraisers/${step.fundraiserId}` } : step.key === "advisor" && unnamed ? { ...STEP.advisor, title: "Add your advisor", text: `Your club is registered. Please add their name and email address${unnamed.advisorBy ? ` by ${longDate(unnamed.advisorBy)}` : ""}. If you're not sure who to ask, reply to any of our emails and we'll be happy to help.`, button: "Add your advisor" } : step.key === "advisor" && fundraisers.some((f) => f.id === step.fundraiserId && f.sharedEventId) ? { ...STEP.advisor, text: "Your club is registered, and your advisor needs to approve before your page opens. We recommend asking in person, and we've prepared a message you can send." } : step.key === "school" && going ? { ...STEP.school, text: "Your club is registered, and your school needs to approve before your page opens. We've prepared a message you can send." } : STEP[step.key];
  // They came from a project's link but the club isn't in that project yet.
  const invited = me.canEdit ? open.find((p) => p.id === query.join && !joined.has(p.id)) : undefined;
  // What's left before this season's fundraiser counts. Same rule as Track clubs. Only the project with a club target has a season.
  const current = open.find((p) => joined.has(p.id) && p.clubTarget > 0), signUp = current && me.as !== "advisor" ? await planOf(team, current.id) : null;
  const inFor = current && me.as !== "advisor" ? commitment({
    teamId: team, name: me.club.name, projectEnd: current.end, highSchool: profile?.schoolType === "high-school", advisorEmail: profile?.advisorEmail ?? null, advisorDecision: answer ?? null, advisorDecidedOn: null,
    advisorChecks: !!advisorChecks(profile), schoolOk: profile?.schoolPermission === "yes", joinedOn: current.start, activatedOn: null, remindersOff: false, fundraisers: fundraisers.filter((f) => f.projectId === current.id).map((f) => fundraiserState(f)),
  }, leaders.length, daysFor(current), signUp) : null;
  // A cancelled page's money goes back to its buyers.
  const counted = fundraisers.filter((f) => f.status !== "cancelled"), kept = await keptFor(counted), money = withKept(moneyFor(counted.flatMap((f) => f.payments), counted.flatMap(costsOf)), counted.reduce((n, f) => n + (kept.get(f.id) ?? 0), 0));

  // The chat for the fundraiser they're in. Otherwise the one for a project they're in.
  const theirs = participations.filter((p) => (going ? p.project.id === going.projectId : p.project.open && p.project.chatUrl))[0]?.project;
  const chatUrl = groupChat(profile?.schoolType, theirs?.chatUrl, going ? (await findEvent(going.sharedEventId!))?.chatUrl : null);
  const bookingUrl = open.find((p) => p.bookingUrl)?.bookingUrl, quiet = me.canEdit && await remindersOff(team);
  return (
    <DashboardPage width="lg">
      <DashboardHeader title={me.club.name} />
      {me.as !== "leader" ? <Notice>{me.as === "advisor" ? "You're viewing this club as its advisor. You can see everything here, while leaders manage the planning." : "You're viewing this club as a staff member."}</Notice> : null}
      {me.as === "staff" ? <StaffSummary teamId={team} projectId={(going ?? fundraisers[0])?.projectId ?? current?.id} day={today()} next={invited ? null : { title, href: to(team, step.fundraiserId) }} /> : null}

      {activated && (me.as === "advisor" || (me.as === "staff" && (answer === "no" || paused))) ? (
        <section aria-label="Your answer" className="rounded-3xl bg-muted p-6 sm:p-9">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{answer === "yes" ? "You approved this club" : answer === "no" ? me.as === "staff" ? "The advisor withdrew approval" : "You withdrew your approval" : "Approve this club?"}</h2>
          <p className="mt-3 max-w-[60ch] text-lg leading-relaxed text-muted-foreground">{answer === "yes" ? (advisorChecks(profile) ? "We'll email you each time the club submits a fundraiser, and it won't be published without your approval. " : "Our team prepares or reviews every fundraiser before it's published, and we'll email you when the club submits one. ") + "You can withdraw your approval at any time, which pauses the club's active pages until you approve it again." : answer === "no" ? "The club's active pages are paused, and new fundraisers can't be published. Approving the club will reopen them." : `Your approval confirms that your school permits online payments and supports this club fundraising for ${BRAND.name}. Our team prepares or reviews every page before it's published.`} <a className={textLink} href={`${SITE_URL}/advisors`}>Read the advisor guide</a></p>
          <ActionForm className="mt-6" action={advise.bind(null, team)} confirm={answer === "yes" ? "Withdraw approval? The club's active pages will be paused immediately, and we'll email its leaders." : answer === "no" ? "Approve this club? Any paused pages will reopen immediately and begin accepting payments." : undefined}><div className="flex flex-wrap gap-3">
            {answer !== "yes" ? <SubmitButton size="lg" name="decision" value="yes">{answer === "no" ? "Approve this club" : "Yes, I approve"}</SubmitButton> : null}
            {answer !== "no" ? <SubmitButton size="lg" variant="outline" name="decision" value="no">{answer === "yes" ? "Withdraw approval" : "Not at this time"}</SubmitButton> : null}
          </div></ActionForm>
          {me.as === "advisor" && answer !== "no" && profile?.schoolType === "high-school" ? <ActionForm className="mt-6 items-start gap-2 border-t border-border pt-6" action={async () => { "use server"; return askEachTime(team, !advisorChecks(await getProfile(team))); }}>
            <p className="text-base text-muted-foreground">{advisorChecks(profile) ? "You approve each fundraiser before it's published." : "The club can publish a fundraiser once our team has approved it. Your individual approval isn't required."}</p>
            <SubmitButton variant="outline">{advisorChecks(profile) ? "Don't ask for my approval each time" : "Ask for my approval each time"}</SubmitButton>
          </ActionForm> : null}
        </section>
      ) : null}

      {/* Advisors have their own answer above. What's next is for the people who can do it. Staff see it as one line above. */}
      {!me.canEdit || (me.as === "staff" && !invited) ? null : invited ? (
        <section className="rounded-3xl bg-muted p-6 sm:p-9">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Join {invited.name}?</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{invited.summary} {me.club.name} is already registered, so there&apos;s nothing else to complete.</p>
          <ActionForm className="mt-6 items-start" action={async () => { "use server"; return join(team, invited.id); }}><SubmitButton size="lg" pending="Joining…">Join this project</SubmitButton></ActionForm>
        </section>
      ) : (
        <section aria-label="Next step" className="rounded-3xl bg-muted p-6 sm:p-9">
                    <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{text}</p>
          <Link className={`${buttonClasses({ size: "lg" })} mt-6`} href={to(team, step.fundraiserId)}>{button}</Link>
          {step.key !== "event" && upcoming ? <p className="mt-5 text-base text-muted-foreground">{activated ? <>You can also join <Link className={textLink} href={`/clubs/${team}/events/${upcoming.slug}`}>{upcoming.title}</Link> on {longDate(upcoming.eventDate)}.</> : `Once your club is set up, you can join ${upcoming.title} on ${longDate(upcoming.eventDate)}. Registration closes ${longDate(upcoming.joinBy)}.`}</p> : null}
          {bookingUrl && step.key !== "event" && !fundraisers.some((f) => f.publishedAt || f.sharedEventId) ? <p className="mt-5 text-base text-muted-foreground">Would you like to plan together? <a className={textLink} href={bookingUrl} target="_blank" rel="noopener noreferrer">Book a brief call</a>.</p> : null}
        </section>
      )}

      {going && answer !== "no" ? <section className="flex flex-col gap-3">
        <SectionTitle>Your checklist</SectionTitle>
        <Rows>{eventSteps({ ...fundraiserState(going), photosSent: sent.photos.has(going.id), feedbackSent: sent.feedback.has(going.id) }, { highSchool, named: highSchool ? !!profile?.advisorEmail : !!going.chaperonePhone, block: going.status === "approved" ? schoolBlock(profile, going) : null }, today()).map((s, i, all) => <Row key={s.title} title={s.title} text={s.text} side={s.done ? s.side ?? "Done" : i === all.findIndex((x) => !x.done) ? <strong className="font-medium text-foreground">Next</strong> : ""} />)}</Rows>
        {going.status === "approved" && chatUrl && me.as === "leader" ? <div className="mt-6"><GroupChat url={chatUrl} highSchool={highSchool} /></div> : null}
      </section> : inFor && answer !== "no" && !fundraisers.some((f) => f.publishedAt) ? <section className="flex flex-col gap-3">
        <SectionTitle>{inFor.count ? "Your spot is confirmed" : "Before your spot is confirmed"}</SectionTitle>
        <p className="text-base text-muted-foreground">{inFor.count ? `Your club is scheduled for ${inFor.fundraiser!.title} ${whenText(inFor.fundraiser!.kind, inFor.date!)}.` : inFor.date ? `Your date is ${longDate(inFor.date)}. Here's what's left to complete.` : "Choose a date and submit your page to confirm your spot."}</p>
        {inFor.count ? null : <Rows>{inFor.steps.map((s) => <Row key={s.key} title={s.label} side={s.done ? "Done" : "To do"} />)}</Rows>}
      </section> : null}

      {fundraisers.length ? <Figures large items={[{ label: "Collected", value: dollars(money.collected) }, { label: "Fees and event costs", value: dollars(money.fees + money.sponsor + money.costs) }, { label: "To the project", value: dollars(money.net) }, { label: "Deposited", value: dollars(money.settled) }]} /> : null}
      {money.collected ? <p className="-mt-4 text-base text-muted-foreground">Fees and costs to date: {dollars(money.fees)} in payment processing fees, about {dollars(money.sponsor)} for our fiscal sponsor&apos;s 7% fee, and {dollars(money.costs)} in event costs. The deposited amount is shown before the 7% fee.</p> : null}

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4"><SectionTitle>Fundraisers</SectionTitle>{fundraisers.length && me.canEdit && !fundraisers.some((f) => f.sharedEventId && (f.status === "approved" || f.status === "published")) ? <Link className={textLink} href={`/clubs/${team}/fundraisers/new`}>Start another</Link> : null}</div>
        {fundraisers.length ? <Rows>{fundraisers.map((f) => {
          const { money: m } = summary(f), state = fundraiserState(f), [done, all] = state.event ? [state.event.sold, state.event.goal] : [m.collected, f.goalCents];
          return <Row key={f.id} link={Link} href={`/clubs/${team}/fundraisers/${f.id}`} title={f.title}
            text={<><Facts items={[f.sharedEventId ? "Team Fundraiser" : KIND_LABEL[f.kind as Kind], f.eventDate && `${f.kind === "donation" ? "Until " : ""}${shortDate(f.eventDate)}`]} />{f.publishedAt && f.status !== "cancelled" ? <span className="mt-3 block max-w-sm"><ProgressBar value={Math.min(done, all)} max={all} label={progress(state)} /><span className="mt-1.5 block">{progress(state)}</span></span> : null}</>}
            side={<StatusBadge status={f.status === "published" && f.pausedAt ? "Paused" : me.as === "advisor" && advisorChecks(profile) && !f.advisorOkAt && (f.status === "in_review" || f.status === "approved") ? "Awaiting your approval" : f.sharedEventId && f.status === "approved" && schoolBlock(profile, f) ? unnamed ? "Registered" : "Awaiting approval" : STATUS_LABEL[f.status as Status]} />} />;
        })}</Rows> : <p className="text-base text-muted-foreground">{older.length || (me.as !== "leader" && participations.length) || participations.some((p) => p.reportedCents) ? "No fundraisers have been planned in Bridge yet." : me.as === "leader" ? "Your first fundraiser will appear here." : "This club hasn't planned a fundraiser yet."}</p>}
        {older.length ? <><p className="mt-3 text-base text-muted-foreground">These pages were created before your club began planning in Bridge, so they aren&apos;t included in the totals above.</p><Rows>{older.map((p) => <Row key={p.id} title={p.name} text="View its page for the total raised" href={publicPage(p.slug)} side={answer === "no" ? <StatusBadge status="Paused" /> : undefined} />)}</Rows></> : null}
      </section>

      <div className="grid gap-10 md:grid-cols-2">
        <section className="flex flex-col gap-3">
          <SectionTitle>Projects</SectionTitle>
          {participations.length ? <Rows>{participations.map((p) => <Row key={p.id} title={p.project.name} text={p.reportedCents ? `Reported total: ${dollars(p.reportedCents)}` : p.joined ? `Joined ${shortDate(p.joined)}` : undefined} side={p.project.open ? "Open" : p.reportedCents ? "Finished" : <a className={textLink} href={`${FUNDRAISE_URL}/dashboard`}>Send your results</a>} />)}</Rows> : <p className="text-base text-muted-foreground">Your club hasn&apos;t joined a project yet.</p>}
          <p><Link className={textLink} href={`/clubs/${team}/projects`}>See all projects</Link></p>
        </section>
        <section className="flex flex-col gap-3">
          <SectionTitle>Leaders</SectionTitle>
          {leaders.length ? <Rows>{leaders.map((l) => <Row key={l.email} title={l.name} text={l.email} />)}</Rows> : <p className="text-base text-muted-foreground">This club doesn&apos;t currently have a leader.</p>}
          {me.canEdit ? <p><Link className={textLink} href={`/clubs/${team}/people`}>Invite or change leaders</Link></p> : null}
        </section>
      </div>

      {me.as === "staff" && !activated ? null : <section className="flex flex-col gap-3">
        {me.as === "staff" ? <SectionTitle>Reminders</SectionTitle> : <><SectionTitle>Need help?</SectionTitle>
        <Rows>
          {bookingUrl && me.as !== "advisor" ? <Row title="Book a brief call" text={going ? "We're happy to answer any questions about the event." : "We can choose a date and build your page together."} href={bookingUrl} /> : null}
          <Row title="Email us" text={BRAND.email} href={`mailto:${BRAND.email}`} />
          {me.as === "advisor" || !chatUrl ? null : <Row title="Instagram group chat" text="Share ideas with leaders of other clubs. Joining is optional." href={chatUrl} />}
          <Row title="Our EIN and fiscal sponsorship" text="How funds are managed, along with documentation for your school." href={`${SITE_URL}/fiscal-sponsorship`} />
          <Row title="For advisors and parents" text="How funds are managed, applicable fees and what we ask of schools." href={`${SITE_URL}/advisors`} />
        </Rows></>}
        {me.canEdit && activated ? <ActionForm className="items-start gap-3" action={setReminders.bind(null, team, quiet)}>
          <p className="text-base text-muted-foreground">{quiet ? "Reminder emails are off for this club." : "We'll email a brief reminder when something is due, no more than once a day."}</p>
          <SubmitButton variant="outline" size="sm">{quiet ? "Turn reminders on" : "Turn reminders off"}</SubmitButton>
        </ActionForm> : null}
      </section>}
    </DashboardPage>
  );
}
