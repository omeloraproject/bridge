import Link from "next/link";
import { BRAND, buttonClasses, DashboardHeader, DashboardPage, Figures, Notice, ProgressBar, Row, Rows, SectionTitle, StatusBadge, textLink } from "@omelora/sunrise";
import { GroupChat } from "@/components/clubs/GroupChat";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { leadersOf, requireClub } from "@/lib/clubs/access";
import { dollars, KIND_LABEL, longDate, moneyFor, nextStep, shortDate, STATUS_LABEL, type Kind, type Status, type StepKey } from "@/lib/clubs/domain";
import { advisorChecks, schoolBlock, summary, workspace } from "@/lib/clubs/fundraisers";
import { olderPagesOf, openProjects, today } from "@/lib/clubs/records";
import { commitment, daysFor, whenText } from "@/lib/clubs/commit";
import { eventSteps } from "@/lib/clubs/event-rules";
import { firstEvent, joinable } from "@/lib/clubs/events";
import { progress } from "@/lib/clubs/follow-up";
import { advise, askEachTime, join, setReminders } from "./actions";
import { getProfile } from "@/lib/clubs/fundraisers";
import { fundraiserState, remindersOff } from "@/lib/clubs/reminders";
import { planOf } from "@/lib/clubs/registration";
import { FUNDRAISE_URL, groupChat, publicPage, SITE_URL } from "@/lib/urls";

export const dynamic = "force-dynamic";

const STEP: Record<StepKey, { title: string; text: string; button: string; to: (team: string, f?: string) => string }> = {
  activate: { title: "Set up your club", text: "Tell us about your school so we can suggest fundraisers that will work there. It takes two minutes.", button: "Set up your club", to: (t) => `/clubs/${t}/setup` },
  event: { title: "Join our next event", text: "We book the place and make your page. Your club brings the people.", button: "See the event", to: (t) => `/clubs/${t}/fundraisers/new` },
  join: { title: "Join the next project", text: "Your club is already registered, so this is all it takes.", button: "See the project", to: (t) => `/clubs/${t}/projects` },
  choose: { title: "Pick your fundraiser", text: "Answer a few questions and we'll show you what fits your school, your crowd and your calendar.", button: "Find a fundraiser", to: (t) => `/clubs/${t}/fundraisers/new` },
  finish: { title: "Finish your draft", text: "Your page is started. Check the details and send it to us, so your club is in.", button: "Keep going", to: (t, f) => `/clubs/${t}/fundraisers/${f}/edit` },
  review: { title: "We're reviewing it", text: "We'll email you, usually within two days. This is a good time to tell members the date.", button: "Look it over", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  changes: { title: "One thing to change", text: "We left a note on your fundraiser. Update it and send it back.", button: "See the note", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  advisor: { title: "We said yes. Your advisor is next.", text: "It can't go live until your advisor approves it. Ask in person if you can. We have a message ready for you to send.", button: "Ask your advisor", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  school: { title: "We said yes. Your school is next.", text: "Your school has to be okay with online payments before you go live. We have a message ready for you to send.", button: "Ask your school", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  publish: { title: "You're approved. Go live.", text: "Take one last look, then publish. Your page and posters are ready as soon as you do.", button: "Publish it", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  share: { title: "Get the word out", text: "Your page is live. Posters, graphics and captions are ready to use.", button: "Share it", to: (t, f) => `/clubs/${t}/fundraisers/${f}/share` },
  handout: { title: "Finish handing out orders", text: "A few orders haven't been checked off yet.", button: "Open the order list", to: (t, f) => `/clubs/${t}/fundraisers/${f}/orders` },
  thanks: { title: "Thank you for coming", text: "We'll close your page and finish your total. Got a photo from the event? Reply to any of our emails with it.", button: "See what you raised", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  close: { title: "Wrap it up", text: "Your fundraiser is over. Close the page so nobody else can pay.", button: "Close it", to: (t, f) => `/clubs/${t}/fundraisers/${f}` },
  again: { title: "Nice work. Want to go again?", text: "You have everything you need to run another one.", button: "Start another", to: (t) => `/clubs/${t}/fundraisers/new` },
};

export default async function ClubPage({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Promise<{ join?: string }> }) {
  const [{ team }, query] = await Promise.all([params, searchParams]);
  const me = await requireClub(team);
  const [{ activated, fundraisers, participations }, open, leaders, profile, events] = await Promise.all([workspace(team), openProjects(), leadersOf(team), getProfile(team), joinable(team)]);
  const event = profile?.advisorDecision === "no" ? undefined : activated ? events[0] : await firstEvent(team) ?? undefined;
  // Signed up for an event, but we don't know who's coming with them yet.
  const unnamed = fundraisers.find((f) => f.sharedEventId && f.status === "approved" && profile?.schoolType === "high-school" && !profile.advisorEmail);
  const highSchool = profile?.schoolType === "high-school", going = fundraisers.find((f) => f.sharedEventId && (f.status === "approved" || f.status === "published"));
  const answer = profile?.advisorDecision;
  const older = await olderPagesOf(team, fundraisers.map((f) => f.airtableId));
  const paused = fundraisers.some((f) => f.status === "published" && f.pausedAt);
  const joined = new Set(participations.map((p) => p.project.id));
  const step = nextStep({
    activated, openProject: open.length > 0, inOpenProject: open.some((p) => joined.has(p.id)), today: today(), event: !!event,
    fundraisers: fundraisers.map((f) => ({ id: f.id, status: f.status, shared: !!f.sharedEventId, eventDate: f.eventDate, orderDeadline: f.orderDeadline, unfulfilled: f.kind === "product" ? summary(f).unfulfilled : 0, needs: ({ advisor: "advisor", school: "school", stopped: "advisor" } as const)[schoolBlock(profile, f) ?? ("" as "advisor")] })),
  });
  const { button, title, text, to } = step.key === "event" && event ? { ...STEP.event, title: `Join ${event.title}`, text: `${longDate(event.eventDate)} at ${event.location}. We book the place and make your page. Your club sells tickets and brings its people. Join by ${longDate(event.joinBy)}.`, to: () => `/clubs/${team}/events/${event.slug}` } : step.key === "advisor" && unnamed ? { ...STEP.advisor, title: "You're in. Add your advisor next.", text: `We need their name and email${unnamed.advisorBy ? ` by ${longDate(unnamed.advisorBy)}` : ""}. Not sure who to ask? Reply to any of our emails and we'll help.`, button: "Add your advisor" } : step.key === "advisor" && fundraisers.some((f) => f.id === step.fundraiserId && f.sharedEventId) ? { ...STEP.advisor, title: "You're in. Your advisor is next." } : step.key === "school" && going ? { ...STEP.school, title: "You're in. Your school is next.", text: "Your school has to approve before your page opens. We have a message ready for you to send." } : STEP[step.key];
  // They came from a project's link but the club isn't in that project yet.
  const invited = me.canEdit ? open.find((p) => p.id === query.join && !joined.has(p.id)) : undefined;
  // What's left before this season's fundraiser counts. Same rule as Track clubs.
  const current = open.find((p) => joined.has(p.id)), signUp = current && me.as !== "advisor" ? await planOf(team, current.id) : null;
  const inFor = current && me.as !== "advisor" ? commitment({
    teamId: team, name: me.club.name, projectEnd: current.end, highSchool: profile?.schoolType === "high-school", advisorEmail: profile?.advisorEmail ?? null, advisorDecision: answer ?? null, advisorDecidedOn: null,
    advisorChecks: !!advisorChecks(profile), schoolOk: profile?.schoolPermission === "yes", joinedOn: current.start, activatedOn: null, remindersOff: false, fundraisers: fundraisers.filter((f) => f.projectId === current.id).map((f) => fundraiserState(f)),
  }, leaders.length, daysFor(current), signUp) : null;
  const money = moneyFor(fundraisers.flatMap((f) => f.payments), fundraisers.flatMap((f) => f.costs));

  const chatUrl = groupChat(profile?.schoolType, participations.find((p) => p.project.open && p.project.chatUrl)?.project.chatUrl);
  const bookingUrl = open.find((p) => p.bookingUrl)?.bookingUrl, quiet = me.canEdit && await remindersOff(team);
  return (
    <DashboardPage width="lg">
      <DashboardHeader title={me.club.name} />
      {me.as !== "leader" ? <Notice>{me.as === "advisor" ? "You're an advisor. You can see everything here, and leaders do the planning." : "You're viewing this club as staff."}</Notice> : null}

      {activated && (me.as === "advisor" || (me.as === "staff" && (answer === "no" || paused))) ? (
        <section aria-label="Your answer" className="rounded-3xl bg-muted p-6 sm:p-9">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{answer === "yes" ? "You approved this club" : answer === "no" ? me.as === "staff" ? "The advisor asked us to stop" : "You asked us to stop" : "Can this club raise money online?"}</h2>
          <p className="mt-3 max-w-[60ch] text-lg leading-relaxed text-muted-foreground">{answer === "yes" ? (advisorChecks(profile) ? "We'll email you each time the club sends us a fundraiser. It can't go live until you approve it. " : "We check each fundraiser before it goes live, and email you when the club sends us one. ") + "You can stop the club any time. That pauses its open pages, so nobody can pay, until you say yes again." : answer === "no" ? "Nothing new can go live, and any open page is paused, so nobody can pay. Saying yes opens it again." : "Saying yes means your school allows online payments and is okay with this club fundraising for Omelora. We still check every page before it goes live."} <a className={textLink} href={`${SITE_URL}/advisors`}>How it works</a></p>
          <ActionForm className="mt-6" action={advise.bind(null, team)} confirm={answer === "yes" ? "Stop this club? Its open pages pause right away, and we'll email its leaders." : answer === "no" ? "Let this club go ahead? Any page you paused opens again right away, and people can pay." : undefined}><div className="flex flex-wrap gap-3">
            {answer !== "yes" ? <SubmitButton size="lg" name="decision" value="yes">{answer === "no" ? "Let them go ahead" : "Yes, they can"}</SubmitButton> : null}
            {answer !== "no" ? <SubmitButton size="lg" variant="outline" name="decision" value="no">{answer === "yes" ? "Stop this club" : "No, not now"}</SubmitButton> : null}
          </div></ActionForm>
          {me.as === "advisor" && answer !== "no" && profile?.schoolType === "high-school" ? <ActionForm className="mt-6 items-start gap-2 border-t border-border pt-6" action={async () => { "use server"; return askEachTime(team, !advisorChecks(await getProfile(team))); }}>
            <p className="text-base text-muted-foreground">{advisorChecks(profile) ? "You approve each fundraiser before it goes live." : "The club can publish once we approve a fundraiser. You don't have to approve each one."}</p>
            <SubmitButton variant="outline">{advisorChecks(profile) ? "Don't ask me each time" : "Ask me each time"}</SubmitButton>
          </ActionForm> : null}
        </section>
      ) : null}

      {/* Advisors have their own answer above. What's next is for the people who can do it. */}
      {!me.canEdit ? null : invited ? (
        <section className="rounded-3xl bg-muted p-6 sm:p-9">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Join {invited.name}?</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{invited.summary} {me.club.name} is already registered, so there&apos;s nothing else to fill in.</p>
          <ActionForm className="mt-6 items-start" action={async () => { "use server"; return join(team, invited.id); }}><SubmitButton size="lg" pending="Joining…">Join this project</SubmitButton></ActionForm>
        </section>
      ) : (
        <section aria-label="Next step" className="rounded-3xl bg-muted p-6 sm:p-9">
          <p className="text-base font-medium text-muted-foreground">Next</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{text}</p>
          <Link className={`${buttonClasses({ size: "lg" })} mt-6`} href={to(team, step.fundraiserId)}>{button}</Link>
          {step.key !== "event" && event && activated ? <p className="mt-5 text-base text-muted-foreground">You can also join <Link className={textLink} href={`/clubs/${team}/events/${event.slug}`}>{event.title}</Link> on {longDate(event.eventDate)}.</p> : null}
          {bookingUrl && step.key !== "event" && !fundraisers.some((f) => f.publishedAt || f.sharedEventId) ? <p className="mt-5 text-base text-muted-foreground">Want to plan it together? <a className={textLink} href={bookingUrl} target="_blank" rel="noopener noreferrer">Book a short call</a>.</p> : null}
        </section>
      )}

      {going && answer !== "no" ? <section className="flex flex-col gap-3">
        <SectionTitle>Things to do</SectionTitle>
        <Rows>{eventSteps(fundraiserState(going), { highSchool, named: highSchool ? !!profile?.advisorEmail : !!going.chaperonePhone, block: going.status === "approved" ? schoolBlock(profile, going) : null }, today()).map((s, i, all) => <Row key={s.title} title={s.title} text={s.text} side={s.done ? "Done" : i === all.findIndex((x) => !x.done) ? <strong className="font-medium text-foreground">Next</strong> : ""} />)}</Rows>
        {going.status === "approved" && chatUrl && me.as === "leader" ? <div className="mt-6"><GroupChat url={chatUrl} highSchool={highSchool} /></div> : null}
      </section> : inFor && answer !== "no" && !fundraisers.some((f) => f.publishedAt) ? <section className="flex flex-col gap-3">
        <SectionTitle>{inFor.count ? "Your club is in" : "Before your club is in"}</SectionTitle>
        <p className="text-base text-muted-foreground">{inFor.count ? `We have you down for ${inFor.fundraiser!.title} ${whenText(inFor.fundraiser!.kind, inFor.date!)}.` : inFor.date ? `Your day is ${longDate(inFor.date)}. Here's what's left.` : "Pick a day and send us your page, and you're in."}</p>
        {inFor.count ? null : <Rows>{inFor.steps.map((s) => <Row key={s.key} title={s.label} side={s.done ? "Done" : "To do"} />)}</Rows>}
      </section> : null}

      {fundraisers.length ? <Figures large items={[{ label: "Collected", value: dollars(money.collected) }, { label: "Fees and event costs", value: dollars(money.fees + money.sponsor + money.costs) }, { label: "To the project", value: dollars(money.net) }, { label: "In the bank", value: dollars(money.settled) }]} /> : null}
      {money.collected ? <p className="-mt-4 text-base text-muted-foreground">Fees and costs so far: {dollars(money.fees)} to process payments, about {dollars(money.sponsor)} for Hack Club, which holds our money and keeps 7%, and {dollars(money.costs)} in event costs. What&apos;s in the bank is before Hack Club&apos;s 7%.</p> : null}

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4"><SectionTitle>Fundraisers</SectionTitle>{fundraisers.length && me.canEdit && !fundraisers.some((f) => f.sharedEventId && (f.status === "approved" || f.status === "published")) ? <Link className={textLink} href={`/clubs/${team}/fundraisers/new`}>Start another</Link> : null}</div>
        {fundraisers.length ? <Rows>{fundraisers.map((f) => {
          const { money: m } = summary(f), state = fundraiserState(f), [done, all] = state.event ? [state.event.sold, state.event.goal] : [m.collected, f.goalCents];
          return <Row key={f.id} link={Link} href={`/clubs/${team}/fundraisers/${f.id}`} title={f.title}
            text={<>{KIND_LABEL[f.kind as Kind]}{f.eventDate ? ` · ${f.kind === "donation" ? "Until " : ""}${shortDate(f.eventDate)}` : ""}{f.publishedAt ? <span className="mt-3 block max-w-sm"><ProgressBar value={Math.min(done, all)} max={all} label={progress(state)} /><span className="mt-1.5 block">{progress(state)}</span></span> : null}</>}
            side={<StatusBadge status={f.status === "published" && f.pausedAt ? "Paused" : me.as === "advisor" && advisorChecks(profile) && !f.advisorOkAt && (f.status === "in_review" || f.status === "approved") ? "Needs your OK" : f.sharedEventId && f.status === "approved" && schoolBlock(profile, f) ? unnamed ? "You're in" : "Waiting for a yes" : STATUS_LABEL[f.status as Status]} />} />;
        })}</Rows> : <p className="text-base text-muted-foreground">Nothing yet. Your first one will show up here.</p>}
        {older.length ? <><p className="mt-3 text-base text-muted-foreground">Pages from before you planned fundraisers here. The totals above don&apos;t include them.</p><Rows>{older.map((p) => <Row key={p.id} title={p.name} text="See its page for what it raised" href={publicPage(p.slug)} side={answer === "no" ? <StatusBadge status="Paused" /> : undefined} />)}</Rows></> : null}
      </section>

      <div className="grid gap-10 md:grid-cols-2">
        <section className="flex flex-col gap-3">
          <SectionTitle>Projects</SectionTitle>
          {participations.length ? <Rows>{participations.map((p) => <Row key={p.id} title={p.project.name} text={p.reportedCents ? `You told us you raised ${dollars(p.reportedCents)}` : p.joined ? `Joined ${shortDate(p.joined)}` : undefined} side={p.project.open ? "Open" : p.reportedCents ? "Finished" : <a className={textLink} href={`${FUNDRAISE_URL}/dashboard`}>Send your results</a>} />)}</Rows> : <p className="text-base text-muted-foreground">Your club hasn&apos;t joined a project yet.</p>}
          <p><Link className={textLink} href={`/clubs/${team}/projects`}>See all projects</Link></p>
        </section>
        <section className="flex flex-col gap-3">
          <SectionTitle>Leaders</SectionTitle>
          {leaders.length ? <Rows>{leaders.map((l) => <Row key={l.email} title={l.name} text={l.email} />)}</Rows> : <p className="text-base text-muted-foreground">Nobody is leading this club right now.</p>}
          {me.canEdit ? <p><Link className={textLink} href={`/clubs/${team}/people`}>Invite or change leaders</Link></p> : null}
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <SectionTitle>Need help?</SectionTitle>
        <Rows>
          {bookingUrl && me.as !== "advisor" ? <Row title="Book a short call" text={going ? "Ask us anything about the event." : "We'll pick a date and build your page together."} href={bookingUrl} /> : null}
          <Row title="Write to us" text={BRAND.email} href={`mailto:${BRAND.email}`} />
          {me.as === "advisor" || !chatUrl ? null : <Row title="Instagram group chat" text="Optional. Swap ideas with leaders of other clubs. Opens on your phone." href={chatUrl} />}
          <Row title="Our EIN, and how the money moves" text="Who the money belongs to, and what to give your school." href={`${SITE_URL}/fiscal-sponsorship`} />
          <Row title="For advisors and parents" text="The money, the fees, and what we ask of a school." href={`${SITE_URL}/advisors`} />
        </Rows>
        {me.canEdit && activated ? <ActionForm className="items-start gap-3" action={setReminders.bind(null, team, quiet)}>
          <p className="text-base text-muted-foreground">{quiet ? "Reminder emails are off for this club." : "We email a short reminder when something's due, at most one a day."}</p>
          <SubmitButton variant="outline" size="sm">{quiet ? "Turn reminders on" : "Turn reminders off"}</SubmitButton>
        </ActionForm> : null}
      </section>
    </DashboardPage>
  );
}
