"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Choice, ChoiceGroup, InstagramIcon, Input, Notice, QRCode, StepList, buttonClasses } from "@omelora/sunrise";
import { CodeForm } from "@/components/clubs/CodeForm";
import { POLICY } from "@/lib/clubs/policy";
import { register, type JoinResult } from "./actions";

type Club = { id: string; name: string; location: string };


export function JoinForm({ projectId, siteUrl, chatUrl, invite }: { projectId: string; siteUrl: string; chatUrl: string; invite: { code: string; clubName: string; location: string } | null }) {
  // No link, no group chat step.
  const steps = ["Payments", "Your club", ...(chatUrl ? ["Group chat"] : []), "Confirm email"], last = steps.length - 1;
  const [payments, setPayments] = useState("");
  const [highSchool, setHighSchool] = useState(false);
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
    const address = step === 2 ? form.querySelector<HTMLInputElement>('input[name="email"]') : null;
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
  return (
    <div ref={top} className="relative scroll-mt-6">
      <div className="mb-8 lg:absolute lg:right-full lg:top-0 lg:mb-0 lg:mr-8 lg:h-full lg:w-40">
        <StepList className="lg:sticky lg:top-8" steps={steps} current={waiting ? steps.length : step} onStep={busy ? undefined : go} />
      </div>
      {waiting ? <div className="flex flex-col gap-5"><div><h2 className="text-xl font-semibold tracking-tight">Check your email</h2><p className="mt-1 text-base text-muted-foreground">We sent a code to {result!.email}. Your answers are saved.</p></div>
        <CodeForm email={result!.email!} next={result!.next!} onChangeEmail={() => go(2)} /></div> : null}
      <form noValidate hidden={waiting} onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }}>
        <input type="hidden" name="project" value={projectId} />
        <input type="hidden" name="invite" value={invite?.code ?? ""} />
        <input type="hidden" name="teamId" value={club?.id ?? ""} />
        <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>

        <section {...part(1)}>
          <ChoiceGroup legend="Can your club take payments online?" hint={POLICY.short}>
            <Choice name="onlinePayments" value="yes" required checked={payments === "yes"} onChange={() => setPayments("yes")}>Yes, our school allows it</Choice>
            <Choice name="onlinePayments" value="asking" checked={payments === "asking"} onChange={() => setPayments("asking")} hint="You can register now and ask before your fundraiser goes live.">I need to ask</Choice>
            <Choice name="onlinePayments" value="no" checked={payments === "no"} onChange={() => setPayments("no")}>No, we can only take cash or checks</Choice>
          </ChoiceGroup>
        </section>

        <section {...part(2)}>
          <div className="flex flex-col gap-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Your name" name="name" autoComplete="name" required maxLength={120} />
              <Input label="Your role" name="position" placeholder="President" required maxLength={80} />
            </div>
            <Input label="Email" name="email" type="email" autoComplete="email" required maxLength={200} hint="Use one you'll still have next year. It's how you'll sign in." />
            {invite ? <p className="text-base"><span className="text-muted-foreground">Club: </span><strong className="font-medium">{invite.clubName}</strong></p> : <ClubName club={club} onPick={setClub} />}
            <Input label="School" name="schoolName" autoComplete="organization" required maxLength={160} />
            <ChoiceGroup legend="What kind of school?" columns={3}>
              <Choice name="schoolType" value="college" required onChange={() => setHighSchool(false)}>College</Choice>
              <Choice name="schoolType" value="high-school" onChange={() => setHighSchool(true)}>High school</Choice>
              <Choice name="schoolType" value="other" onChange={() => setHighSchool(false)}>Other</Choice>
            </ChoiceGroup>
            {highSchool ? <Notice>High school clubs need an advisor, who has to approve before you go live. You&apos;ll add their name and email once your club is in, so it&apos;s good to ask someone now. They can read <a className="font-medium text-link underline underline-offset-4" href={`${siteUrl}/advisors`} target="_blank" rel="noopener noreferrer">how it all works</a> first.</Notice> : null}
            <Input key={club?.id ?? ""} label="City and state" name="location" placeholder="Columbus, OH" defaultValue={invite?.location || club?.location || ""} required maxLength={160} />
            <p className="text-base text-muted-foreground">We only use this to check your club and help you plan. <a className="font-medium text-link underline underline-offset-4" href={`${siteUrl}/privacy`} target="_blank" rel="noopener noreferrer">What we do with it</a></p>
          </div>
        </section>

        {chatUrl ? <section {...part(3)}><GroupChat url={chatUrl} highSchool={highSchool} /></section> : null}

        <div className="mt-6 flex flex-col gap-4">
          {result?.error ? <Notice tone="error">{result.error}</Notice> : null}
          <div className="flex gap-3">
            {step > 1 ? <Button variant="outline" size="lg" disabled={busy} onClick={() => go(step - 1)}>Back</Button> : null}
            <Button type="submit" size="lg" className="flex-1" disabled={busy || !payments}>{busy ? "Saving…" : "Continue"}</Button>
          </div>
        </div>
      </form>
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
