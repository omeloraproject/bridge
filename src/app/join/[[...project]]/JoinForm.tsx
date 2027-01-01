"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { StepList } from "@omelora/sunrise";
import { Choices, DraftNote, Field, FieldRow, FormAlert, FormNote, FormSection, HelperAction, Lookup, SubmitArea, useFormDraft } from "@omelora/sunrise/forms";
import { APPROVAL, ONLINE } from "@/components/clubs/Agreement";
import { GroupChat } from "@/components/clubs/GroupChat";
import { CodeForm } from "@/components/clubs/CodeForm";
import { DATE_LABEL, GOAL_CENTS, daysText, inDays, tightTiming, type Days } from "@/lib/clubs/commit";
import { dollars, type Kind } from "@/lib/clubs/domain";
import { POLICY } from "@/lib/clubs/policy";
import { register, type JoinResult } from "./actions";

type Club = { id: string; name: string; location: string };
export type FirstIdea = { key: string; name: string; summary: string; kind: Kind; weeks: number };
/** A shared event's sign-up is one short page: there's nothing for the club to plan. */
export type JoinEvent = { id: string; title: string; /** "Tuesday, January 19" */ advisorBy: string; projects: { id: string; name: string }[] };
/** The days they can pick and quick ideas for each kind of school. */
export type Dates = { days: Days[]; text: string; today: string; ideas: Record<string, FirstIdea[]> };

type Props = { projectId: string; event: JoinEvent | null; siteUrl: string; chatUrl: string; highSchoolChatUrl: string; dates: Dates | null; invite: { code: string; clubName: string; location: string } | null };
/** What's needed to draw the form again after a refresh, besides the answers. */
type Place = { step: number; club: Club | null; result: JoinResult | null };
const EMAIL = "[^\\s@]+@[^\\s@]+\\.[^\\s@]+";

export function JoinForm(props: Props) {
  // "Clear form" starts again with a new, empty form.
  const [round, setRound] = useState(0);
  return <Steps key={round} {...props} onClear={() => setRound((n) => n + 1)} />;
}

function Steps({ onClear, projectId, event, siteUrl, chatUrl, highSchoolChatUrl, dates, invite }: Props & { onClear: () => void }) {
  // No project to plan for, no date step. No link, no group chat step.
  const steps = event ? ["Sign up", "Confirm email"] : ["Payments", "Your club", ...(dates ? ["Your fundraiser"] : []), ...(chatUrl ? ["Group chat"] : []), "Confirm email"], detailStep = event ? 1 : 2, last = steps.length - 1, chatStep = dates ? 4 : 3;
  const [payments, setPayments] = useState("");
  const [school, setSchool] = useState(""), highSchool = school === "high-school";
  const [result, setResult] = useState<JoinResult | null>(null);
  const [club, setClub] = useState<Club | null>(null);
  const [busy, start] = useTransition();
  const [step, setStep] = useState(1);
  const top = useRef<HTMLDivElement>(null), form = useRef<HTMLFormElement>(null), sending = useRef(false), city = useRef<HTMLInputElement>(null), filled = useRef(invite?.location ?? "");
  const waiting = !!result?.email && !!result.next;
  // Switching to their email app for the code can close this page on a phone, so the code step is remembered too.
  const draft = useFormDraft<Place>({ name: `join:${event?.id ?? (projectId || "any")}${invite ? `:${invite.code}` : ""}`, form, state: { step, club, result: waiting ? result : null },
    onRestore: (was) => { if (was.step >= 1 && was.step <= last) setStep(was.step); setClub(was.club); setResult(was.result); } });
  const clear = () => { draft.clear(); onClear(); };
  const pickClub = (next: Club | null) => {
    setClub(next);
    // Fill in the city for a club we know, but never over something they typed.
    if (next?.location && city.current && (!city.current.value.trim() || city.current.value === filled.current)) city.current.value = filled.current = next.location;
  };
  const partOf = (n: number) => top.current?.querySelector<HTMLElement>(`[data-step="${n}"]`);
  const show = () => requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  const go = (n: number) => { setResult(null); setStep(n); show(); requestAnimationFrame(() => partOf(n)?.focus({ preventScroll: true })); };
  const submit = (form: HTMLFormElement) => {
    if (sending.current) return;
    // Only check the part on screen. Each question shows its own problem.
    if ([...partOf(step)?.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select") ?? []].filter((input) => !input.checkValidity()).length) return;
    // "No" ends it here, before we ask who they are.
    if (step < last && payments !== "no") return go(step + 1);
    const data = new FormData(form);
    sending.current = true; setResult(null);
    start(async () => {
      const r = await register(data).catch((): JoinResult => ({ error: "We couldn't submit your registration. Your answers are saved on this device, so please check your connection, refresh the page and try again." }));
      sending.current = false; setResult(r); if (!r.error) show();
    });
  };

  if (result?.stopped) return (
    <div ref={top}><FormSection heading="Thank you for letting us know">
      <p>All of our fundraisers this season rely on online payments, so your club won&apos;t be able to join this time. If your school&apos;s policy changes, we&apos;d love to have you.</p>
      <HelperAction onClick={() => setResult(null)}>Go back</HelperAction>
    </FormSection></div>
  );
  // Moving the answers aside instead of removing them means "use another email" doesn't lose them.
  const part = (n: number) => ({ "data-step": n, hidden: step !== n, tabIndex: -1, "aria-label": `Step ${n} of ${steps.length}: ${steps[n - 1]}`, className: "outline-none" });
  const details = <>
    <FieldRow>
      <Field label="Your name" required>{(p) => <input {...p} name="name" autoComplete="name" required maxLength={120} />}</Field>
      <Field label="Your role" required>{(p) => <input {...p} name="position" placeholder="President" required maxLength={80} />}</Field>
    </FieldRow>
    <Field label="Email" required description="You'll use this address to sign in, so choose one you'll still have next year.">{(p) => <input {...p} name="email" type="email" pattern={EMAIL} autoComplete="email" placeholder="name@email.com" required maxLength={200} />}</Field>
    <FieldRow>
      {invite ? <Field label="Club">{(p) => <input {...p} value={invite.clubName} readOnly />}</Field> : <ClubName club={club} onPick={pickClub} />}
      <Field label="School" required>{(p) => <input {...p} name="schoolName" autoComplete="organization" required maxLength={160} />}</Field>
    </FieldRow>
    <Choices label="School type" required name="schoolType" onPick={setSchool} options={[{ value: "college", label: "College" }, { value: "high-school", label: "High school" }, { value: "other", label: "Other" }]} />
    {highSchool && !event ? <FormNote heading="High school clubs need an advisor">Your advisor approves the club before a fundraiser can be published. We&apos;ll ask for their name and email once your club is registered, and you&apos;re welcome to share <a className="font-medium text-link underline underline-offset-4" href={`${siteUrl}/advisors`} target="_blank" rel="noopener noreferrer">our guide for advisors</a> with them in the meantime.</FormNote> : null}
    <Field label="City and state" required>{(p) => <input {...p} ref={city} name="location" autoComplete="off" placeholder="Columbus, OH" defaultValue={invite?.location ?? ""} required maxLength={160} />}</Field>
  </>;
  return (
    <div ref={top} className="scroll-mt-6">
      {event ? null : <StepList steps={steps} current={waiting ? steps.length : step} onStep={busy ? undefined : go} />}
      {waiting ? <FormSection heading="Check your email"><p>We sent a six-digit code to {result!.email}. Enter it below to confirm your registration.</p>
        <CodeForm inForm email={result!.email!} next={result!.next!} onChangeEmail={() => go(detailStep)} onDone={draft.clear} /></FormSection> : null}
      {draft.restored && !waiting ? <DraftNote onClear={clear} /> : null}
      <form ref={form} noValidate autoComplete="off" hidden={waiting} onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }}>
        {event && event.projects.length > 1 ? null : <input type="hidden" name="project" value={projectId} />}
        <input type="hidden" name="event" value={event?.id ?? ""} />
        <input type="hidden" name="invite" value={invite?.code ?? ""} />
        <input type="hidden" name="teamId" value={club?.id ?? ""} />
        <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>

        {event ? <div {...part(1)}>
          <FormSection>{details}</FormSection>
          <FormSection heading="Your fundraiser">
            <Choices label={ONLINE.label} description={ONLINE.hint} required multiple name="agreeOnline" options={[{ value: "yes", label: ONLINE.agree }]} />
            <Choices label={APPROVAL.label} description={APPROVAL.hint} required name="schoolApproval" options={APPROVAL.options} />
            {event.projects.length > 1 ? <Choices label="Which project would your club like to support?" required name="project" options={event.projects.map((p) => ({ value: p.id, label: p.name }))} /> : null}
            {highSchool ? <Choices label="Will an advisor be able to join your group?" description={`High school clubs need an advisor to approve their participation and attend the event. We'll need their name and email by ${event.advisorBy}, and we're happy to help if you're still looking for someone.`} required name="advisorPlan" options={[{ value: "yes", label: "Yes" }, { value: "unsure", label: "Not sure yet" }]} /> : null}
          </FormSection>
        </div> : <>
          <div {...part(1)}><FormSection><Choices label="Does your school allow your club to accept online payments?" description={POLICY.short} required name="onlinePayments" onPick={setPayments} options={[{ value: "yes", label: "Yes, our school allows it" }, { value: "asking", label: "I need to confirm", hint: "You can register now and confirm before your fundraiser is published." }, { value: "no", label: "No, we can only accept cash or checks" }]} /></FormSection></div>
          <div {...part(2)}><FormSection>{details}</FormSection></div>
        </>}

        {dates ? <div {...part(3)}><FirstDate key={school} dates={dates} ideas={dates.ideas[school] ?? []} highSchool={highSchool} /></div> : null}

        {chatUrl ? <div {...part(chatStep)}><FormSection><div className="mt-2"><GroupChat url={(highSchool && highSchoolChatUrl) || chatUrl} highSchool={highSchool}>
          <Choices label="Have you joined?" name="inGroupChat" multiple options={[{ value: "yes", label: "I've joined the group chat", hint: "Joining is optional, and all important information is also sent by email." }]} />
        </GroupChat></div></FormSection></div> : null}

        {result?.error ? <FormAlert>{result.error}</FormAlert> : null}
        <SubmitArea label={event ? "Register our club" : "Continue"} busyLabel="Saving…" busy={busy} onBack={step > 1 ? () => go(step - 1) : undefined} caption={step === detailStep ? "We only use this information to verify your club and support your planning. Your answers are saved on this device as you type." : undefined} />
      </form>
    </div>
  );
}

/** Pick a fundraiser and a day now. "We're interested" is where clubs used to stall. */
function FirstDate({ dates, ideas, highSchool }: { dates: Dates; ideas: FirstIdea[]; highSchool: boolean }) {
  const [picked, setPicked] = useState(""), [date, setDate] = useState(""), [undecided, setUndecided] = useState(false), [month, setMonth] = useState("");
  const idea = ideas.find((i) => i.key === picked), late = idea && !undecided ? tightTiming(idea, date, dates.today) : null;
  const round = dates.days.length === 1 ? dates.days[0] : dates.days.find((d) => d.name === month);
  return (
    <FormSection heading="Choose your fundraiser and date">
      <p>Select a date from {dates.text}. We suggest a goal of about {dollars(GOAL_CENTS)}, and we&apos;ll help you set prices to reach it. You can make changes until you submit your page for review.</p>
      <Choices label="What would you like to organize?" required={!undecided} name="ideaKey" onPick={setPicked} options={[...ideas.map((i) => ({ value: i.key, label: i.name, hint: i.summary })), { value: "other", label: "Something else", hint: "You can browse every idea once your club is registered." }]} />
      {undecided ? null : <>
        {dates.days.length > 1 ? <Choices label="Which month would you prefer?" required name="plannedMonth" onPick={(name) => { setMonth(name); if (!inDays(date, dates.days.filter((d) => d.name === name))) setDate(""); }} defaultValue={month} options={dates.days.map((d) => ({ value: d.name, label: d.name }))} /> : null}
        {round ? <Field label={idea ? DATE_LABEL[idea.kind] : "Date"} required description={`Available ${daysText([round])}.`}>{(p) => <input {...p} type="date" name="plannedDate" min={round.from} max={round.to} required value={date} onChange={(e) => setDate(e.target.value)} />}</Field> : null}
      </>}
      {late ? <FormNote heading="This may be a tight timeline">{late}</FormNote> : null}
      <Choices label="Still deciding?" multiple name="undecided" onPick={(_, on) => setUndecided(on)} options={[{ value: "yes", label: "We haven't chosen a date yet", hint: "You can still register, and your spot is confirmed once your club has a date." }]} />
      <FormNote heading="What confirms your club's spot">A club leader, a fundraiser, a date and a page submitted for review{highSchool ? ", along with advisor approval" : ""}. We&apos;ll help you prepare the page.</FormNote>
    </FormSection>
  );
}

/** Type a name. If we know the club, pick it, so it never gets added twice. */
function ClubName({ club, onPick }: { club: Club | null; onPick: (club: Club | null) => void }) {
  const [text, setText] = useState(""), [results, setFound] = useState<Club[]>([]);
  const found = club || text.trim().length < 3 ? [] : results;
  useEffect(() => {
    if (club || text.trim().length < 3) return;
    const stop = new AbortController();
    const wait = setTimeout(() => fetch(`/api/clubs/search?q=${encodeURIComponent(text)}`, { signal: stop.signal }).then((r) => r.json()).then((r) => setFound(r.clubs ?? [])).catch(() => undefined), 250);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [text, club]);
  return (
    <Field label="Club" required>{(p) => <Lookup {...p} name="clubName" placeholder="Riverside Key Club" required maxLength={160} value={club?.name ?? text} options={found.map((c) => ({ id: c.id, label: c.name, detail: c.location }))}
      status={club ? "This club is already in our records, so we'll connect your registration to it." : undefined} onType={(t) => { onPick(null); setText(t); }} onPick={(o) => { setText(o.label); onPick(found.find((c) => c.id === o.id) ?? null); }} />}</Field>
  );
}
