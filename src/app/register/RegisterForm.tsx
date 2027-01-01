"use client";
import { useRef, useState, useTransition } from "react";
import { Choices, DraftNote, Field, FieldRow, FormAlert, FormSection, HelperAction, SubmitArea, useFormDraft } from "@omelora/sunrise/forms";
import { CodeForm } from "@/components/clubs/CodeForm";
import { register, type RegisterResult } from "./actions";

const EMAIL = "[^\\s@]+@[^\\s@]+\\.[^\\s@]+";

export function RegisterForm(props: { next: string; activityId: string; countries: string[]; email: string }) {
  const [round, setRound] = useState(0);
  return <Form key={round} {...props} onClear={() => setRound((n) => n + 1)} />;
}

function Form({ next, activityId, countries, email, onClear }: { next: string; activityId: string; countries: string[]; email: string; onClear: () => void }) {
  const form = useRef<HTMLFormElement>(null), [result, setResult] = useState<RegisterResult | null>(null), [busy, start] = useTransition();
  // Their email app can close this page on a phone, so the code step is remembered too.
  const draft = useFormDraft<{ sent: string }>({ name: "volunteer", form, state: { sent: result?.email ?? "" }, onRestore: (was) => { if (was.sent) setResult({ email: was.sent }); } });
  const submit = (el: HTMLFormElement) => {
    if (busy || !el.checkValidity()) return;
    const data = new FormData(el);
    setResult(null);
    start(async () => setResult(await register(data, next).catch((): RegisterResult => ({ error: "We couldn't create your account. Your answers are saved on this device, so please check your connection and try again." }))));
  };
  if (result?.tooYoung) return (
    <FormSection heading="Thank you for wanting to help">
      <p>You need to be at least 13 to have an account, so we haven&apos;t saved your answers. We&apos;d love to have you when you&apos;re older.</p>
      <HelperAction onClick={() => { draft.clear(); onClear(); }}>Start over</HelperAction>
    </FormSection>
  );
  const waiting = !!result?.email;
  return <>
    {waiting ? <FormSection heading="Check your email"><p>We sent a six-digit code to {result!.email}. Enter it below to finish creating your account.</p>
      <CodeForm inForm email={result!.email!} next={next} onChangeEmail={() => setResult(null)} onDone={draft.clear} /></FormSection> : null}
    {draft.restored && !waiting ? <DraftNote onClear={() => { draft.clear(); onClear(); }} /> : null}
    <form ref={form} noValidate hidden={waiting} onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }}>
      <input type="hidden" name="activityId" value={activityId} />
      <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
      <FormSection>
        <FieldRow>
          <Field label="First name" required>{(p) => <input {...p} name="firstName" autoComplete="given-name" required maxLength={80} />}</Field>
          <Field label="Last name" required>{(p) => <input {...p} name="lastName" autoComplete="family-name" required maxLength={80} />}</Field>
        </FieldRow>
        <Field label="Email" required description="We'll send your sign-in codes here, so there's no password to remember.">{(p) => <input {...p} name="email" type="email" pattern={EMAIL} autoComplete="email" placeholder="name@email.com" required maxLength={200} defaultValue={email} />}</Field>
        <Choices label="How old are you?" required name="age" options={[{ value: "child", label: "Under 13" }, { value: "teen", label: "13 to 17" }, { value: "adult", label: "18 or older" }]} />
        <FieldRow>
          <Field label="Country" required>{(p) => <select {...p} name="country" autoComplete="country-name" required defaultValue=""><option value="" disabled>Select your country</option>{countries.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
          <Field label="State or region" note="optional">{(p) => <input {...p} name="state" autoComplete="address-level1" maxLength={80} />}</Field>
        </FieldRow>
        <Field label="School" note="optional">{(p) => <input {...p} name="school" autoComplete="organization" maxLength={160} />}</Field>
      </FormSection>
      {result?.error ? <FormAlert>{result.error}</FormAlert> : null}
      <SubmitArea label="Continue" busyLabel="Sending your code…" busy={busy} />
    </form>
  </>;
}
