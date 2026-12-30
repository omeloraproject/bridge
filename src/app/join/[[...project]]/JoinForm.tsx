"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Choice, ChoiceGroup, InstagramIcon, Input, Notice, QRCode, StepList, buttonClasses } from "@omelora/sunrise";
import { CodeForm } from "@/components/clubs/CodeForm";
import { DATE_LABEL, GOAL_CENTS, tightTiming, type Days } from "@/lib/clubs/commit";
import { DayPicker } from "@/components/clubs/DayPicker";
import { dollars, type Kind } from "@/lib/clubs/domain";
import { POLICY } from "@/lib/clubs/policy";
import { register, type JoinResult } from "./actions";

type Club = { id: string; name: string; location: string };
export type FirstIdea = { key: string; name: string; summary: string; kind: Kind; weeks: number };
/** A shared event's sign-up is one short page: there's nothing for the club to plan. */
export type JoinEvent = { id: string; title: string; /** "Tuesday, January 19" */ advisorBy: string; projects: { id: string; name: string }[] };
/** The days they can pick and quick ideas for each kind of school. */
export type Dates = { days: Days[]; text: string; today: string; ideas: Record<string, FirstIdea[]> };

export function JoinForm({ projectId, event, siteUrl, chatUrl, highSchoolChatUrl, dates, invite }: { projectId: string; event: JoinEvent | null; siteUrl: string; chatUrl: string; highSchoolChatUrl: string; dates: Dates | null; invite: { code: string; clubName: string; location: string } | null }) {
  // No project to plan for, no date step. No link, no group chat step.
  const steps = event ? ["Sign up", "Confirm email"] : ["Payments", "Your club", ...(dates ? ["Your date"] : []), ...(chatUrl ? ["Group chat"] : []), "Confirm email"], detailStep = event ? 1 : 2, last = steps.length - 1, chatStep = dates ? 4 : 3;
  const [payments, setPayments] = useState("");
  const [school, setSchool] = useState(""), highSchool = school === "high-school";
  const [result, setResult] = useState<JoinResult | null>(null);
  const [club, setClub] = useState<Club | null>(null);
  const [busy, start] = useTransition();
  const [step, setStep] = useState(1);
  const top = useRef<HTMLDivElement>(null);
  const partOf = (n: number) => top.current?.querySelector<HTMLElement>(`[data-step="${n}"]`);
  const show = () => requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  const go = (n: number) => { setResult(null); setStep(n); show(); requestAnimationFrame(() => partOf(n)?.focus({ preventScroll: true })); };
  const submit = (form: HTMLFormElement) => {
    // Browsers accept "sam@school", so check for a full address here, while its box is on screen.
    const address = step === detailStep ? form.querySelector<HTMLInputElement>('input[name="email"]') : null;
    address?.setCustomValidity(!address.value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.value.trim()) ? "" : "This email looks incomplete. It should end in something like .com or .edu.");
    // Only check the part on screen. The browser can't point at a question that's hidden.
    for (const input of partOf(step)?.querySelectorAll("input") ?? []) if (!input.reportValidity()) return;
    // "No" ends it here, before we ask who they are.
    if (step < last && payments !== "no") return go(step + 1);
    const data = new FormData(form);
    start(async () => { const r = await register(data); setResult(r); if (!r.error) show(); });
  };

  if (result?.stopped) return (
    <div ref={top}><Notice>
      <p className="font-medium">Thanks for telling us.</p>
      <p className="mt-1">Everything we raise this season is paid online, so your club can&apos;t join this time. If your school changes its mind, come back any time. We&apos;d love to have you.</p>
      <p className="mt-3"><button type="button" className="font-medium text-link underline underline-offset-4" onClick={() => setResult(null)}>Go back</button></p>
    </Notice></div>
  );
  // Moving the answers aside instead of removing them means "use another email" doesn't lose them.
  const waiting = !!result?.email && !!result.next;
  const part = (n: number) => ({ "data-step": n, hidden: step !== n, tabIndex: -1, "aria-label": `Step ${n} of ${steps.length}: ${steps[n - 1]}`, className: "outline-none" });
  const privacy = <p className="text-base text-muted-foreground">We only use this to check your club and help you plan. <a className="font-medium text-link underline underline-offset-4" href={`${siteUrl}/privacy`} target="_blank" rel="noopener noreferrer">What we do with it</a></p>;
  const payment = <ChoiceGroup legend="Can your club take payments online?" hint={POLICY.short}>
            <Choice name="onlinePayments" value="yes" required checked={payments === "yes"} onChange={() => setPayments("yes")}>Yes, our school allows it</Choice>
            <Choice name="onlinePayments" value="asking" checked={payments === "asking"} onChange={() => setPayments("asking")} hint={event ? "Sign up now, and ask before your page opens." : "You can register now and ask before your fundraiser goes live."}>I need to ask</Choice>
            <Choice name="onlinePayments" value="no" checked={payments === "no"} onChange={() => setPayments("no")}>No, we can only take cash or checks</Choice>
          </ChoiceGroup>;
  const details = <div className="flex flex-col gap-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Your name" name="name" autoComplete="name" required maxLength={120} />
              <Input label="Your role" name="position" placeholder="President" required maxLength={80} />
            </div>
            <Input label="Email" name="email" type="email" autoComplete="email" required maxLength={200} hint="Use one you'll still have next year. It's how you'll sign in." />
            {invite ? <p className="text-base"><span className="text-muted-foreground">Club: </span><strong className="font-medium">{invite.clubName}</strong></p> : <ClubName club={club} onPick={setClub} />}
            <Input label="School" name="schoolName" autoComplete="organization" required maxLength={160} />
            <ChoiceGroup legend="What kind of school?" columns={3}>
              <Choice name="schoolType" value="college" required onChange={() => setSchool("college")}>College</Choice>
              <Choice name="schoolType" value="high-school" onChange={() => setSchool("high-school")}>High school</Choice>
              <Choice name="schoolType" value="other" onChange={() => setSchool("other")}>Other</Choice>
            </ChoiceGroup>
            {highSchool && !event ? <Notice>High school clubs need an advisor, who has to approve before you go live. You&apos;ll add their name and email once your club is in, so it&apos;s good to ask someone now. They can read <a className="font-medium text-link underline underline-offset-4" href={`${siteUrl}/advisors`} target="_blank" rel="noopener noreferrer">how it all works</a> first.</Notice> : null}
            <Input key={club?.id ?? ""} label="City and state" name="location" placeholder="Columbus, OH" defaultValue={invite?.location || club?.location || ""} required maxLength={160} />
            {event ? null : privacy}
          </div>;
  return (
    <div ref={top} className="relative scroll-mt-6">
      <div className="mb-8 lg:absolute lg:right-full lg:top-0 lg:mb-0 lg:mr-8 lg:h-full lg:w-40">
        <StepList className="lg:sticky lg:top-8" steps={steps} current={waiting ? steps.length : step} onStep={busy ? undefined : go} />
      </div>
      {waiting ? <div className="flex flex-col gap-5"><div><h2 className="text-xl font-semibold tracking-tight">Check your email</h2><p className="mt-1 text-base text-muted-foreground">We sent a code to {result!.email}. Your answers are saved.</p></div>
        <CodeForm email={result!.email!} next={result!.next!} onChangeEmail={() => go(detailStep)} /></div> : null}
      <form noValidate hidden={waiting} onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }}>
        {event && event.projects.length > 1 ? null : <input type="hidden" name="project" value={projectId} />}
        <input type="hidden" name="event" value={event?.id ?? ""} />
        <input type="hidden" name="invite" value={invite?.code ?? ""} />
        <input type="hidden" name="teamId" value={club?.id ?? ""} />
        <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>

        {event ? <section {...part(1)}><div className="flex flex-col gap-6">
          {details}
          {payment}
          {event.projects.length > 1 ? <ChoiceGroup legend="Which project do you want to raise money for?">{event.projects.map((p) => <Choice key={p.id} name="project" value={p.id} required>{p.name}</Choice>)}</ChoiceGroup> : null}
          {highSchool ? <ChoiceGroup legend="Can you bring an advisor?" hint={`Each high school needs an advisor to approve and come along. We need their name and email by ${event.advisorBy}. For now, just sign up. We'll follow up to help.`} columns={2}>
            <Choice name="advisorPlan" value="yes" required>Yes</Choice><Choice name="advisorPlan" value="unsure">Not sure yet</Choice>
          </ChoiceGroup> : null}
          {privacy}
        </div></section> : <><section {...part(1)}>{payment}</section><section {...part(2)}>{details}</section></>}

        {dates ? <section {...part(3)}><FirstDate key={school} dates={dates} ideas={dates.ideas[school] ?? []} highSchool={highSchool} /></section> : null}

        {chatUrl ? <section {...part(chatStep)}><GroupChat url={(highSchool && highSchoolChatUrl) || chatUrl} highSchool={highSchool} /></section> : null}

        <div className="mt-6 flex flex-col gap-4">
          {result?.error ? <Notice tone="error">{result.error}</Notice> : null}
          <div className="flex gap-3">
            {step > 1 ? <Button variant="outline" size="lg" disabled={busy} onClick={() => go(step - 1)}>Back</Button> : null}
            <Button type="submit" size="lg" className="flex-1" disabled={busy || (!event && !payments)}>{busy ? "Saving…" : event ? "Sign up" : "Continue"}</Button>
          </div>
        </div>
      </form>
    </div>
  );
}

/** Pick a fundraiser and a day now. "We're interested" is where clubs used to stall. */
function FirstDate({ dates, ideas, highSchool }: { dates: Dates; ideas: FirstIdea[]; highSchool: boolean }) {
  const [picked, setPicked] = useState(""), [date, setDate] = useState(""), [undecided, setUndecided] = useState(false);
  const idea = ideas.find((i) => i.key === picked), late = idea && !undecided ? tightTiming(idea, date, dates.today) : null;
  return (
    <div className="flex flex-col gap-6">
      <div><h2 className="text-xl font-semibold tracking-tight">Pick your fundraiser and your day</h2><p className="mt-1 text-base text-muted-foreground">Choose any day from {dates.text}. Plan to raise about {dollars(GOAL_CENTS)}, and we&apos;ll help you set prices that get you there. You can change it all until you send us your page.</p></div>
      <ChoiceGroup legend="What do you want to run?">
        {ideas.map((i) => <Choice key={i.key} name="ideaKey" value={i.key} required={!undecided} checked={picked === i.key} onChange={() => setPicked(i.key)} hint={i.summary}>{i.name}</Choice>)}
        <Choice name="ideaKey" value="other" checked={picked === "other"} onChange={() => setPicked("other")} hint="We'll show you every idea after you sign up.">Something else</Choice>
      </ChoiceGroup>
      {undecided ? null : <DayPicker id="plannedDate" name="plannedDate" days={dates.days} label={idea ? DATE_LABEL[idea.kind] : "What day?"} value={date} onChange={setDate} />}
      {late ? <Notice tone="warning">{late}</Notice> : null}
      <Choice multiple name="undecided" value="yes" checked={undecided} onChange={(e) => setUndecided(e.target.checked)} hint="You can still sign up. Your club is in once it has a day.">We haven&apos;t picked a day yet</Choice>
      <Notice><p className="font-medium">Your club is in when it has:</p><p className="mt-1">a leader, a fundraiser, a day, and a page sent to us{highSchool ? ", plus your advisor's yes" : ""}. We help you with the page.</p></Notice>
    </div>
  );
}

/** Group chats only open in the Instagram app, so phones get a button and computers get a code to scan. */
function GroupChat({ url, highSchool }: { url: string; highSchool: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <InstagramIcon size={52} className="shrink-0" />
        <div><h2 className="text-xl font-semibold tracking-tight">Join the Instagram group chat</h2><p className="mt-1 text-base text-muted-foreground">It&apos;s for leaders of clubs raising money with us. Swap ideas and hear news first.</p></div>
      </div>
      <div className="hidden [@media(pointer:coarse)]:block"><a href={url} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "outline", size: "lg", className: "w-full" })}>Open in Instagram</a></div>
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-muted p-6 text-center [@media(pointer:coarse)]:hidden">
        <QRCode value={url} size={168} label="Code to join the Instagram group chat" />
        <p className="text-base">Scan this with your phone&apos;s camera to join.</p>
        <p className="text-base">Registering on your phone? <a className="font-medium text-link underline underline-offset-4" href={url} target="_blank" rel="noopener noreferrer">Tap here to join</a>.</p>
      </div>
      <Choice multiple name="inGroupChat" value="yes" hint="It's optional. We email you anything important, so you can leave this empty and keep going.">I joined the group chat</Choice>
      {highSchool ? <p className="text-base text-muted-foreground">In high school? Check with your advisor or a parent before you join.</p> : null}
    </div>
  );
}

/** Type a name. If we know the club, pick it, so it never gets added twice. */
function ClubName({ club, onPick }: { club: Club | null; onPick: (club: Club | null) => void }) {
  const [text, setText] = useState("");
  const [results, setFound] = useState<Club[]>([]);
  const found = text.trim().length < 3 ? [] : results;
  useEffect(() => {
    if (club || text.trim().length < 3) return;
    const stop = new AbortController();
    const wait = setTimeout(() => fetch(`/api/clubs/search?q=${encodeURIComponent(text)}`, { signal: stop.signal }).then((r) => r.json()).then((r) => setFound(r.clubs ?? [])).catch(() => undefined), 250);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [text, club]);
  if (club) return (
    <div><p className="sr-input-label">Club</p><p className="mt-1 text-base"><strong className="font-medium">{club.name}</strong>{club.location ? `, ${club.location}` : ""} <button type="button" className="ml-1 font-medium text-link underline underline-offset-4" onClick={() => onPick(null)}>Change</button></p><input type="hidden" name="clubName" value={club.name} /></div>
  );
  return (
    <div>
      <Input label="Club" name="clubName" placeholder="Riverside Key Club" required maxLength={160} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
      {found.length ? <div className="mt-3" role="group" aria-label="Clubs we already know"><p className="sr-input-hint">Is it one of these?</p><ul className="mt-2 flex flex-wrap gap-2">{found.map((c) => <li key={c.id}><Button size="sm" variant="secondary" onClick={() => onPick(c)}>{c.name}{c.location ? ` · ${c.location}` : ""}</Button></li>)}</ul></div> : null}
    </div>
  );
}
