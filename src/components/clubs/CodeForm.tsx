"use client";
import { useState, useTransition } from "react";
import { Button, Input } from "@omelora/sunrise";
import { Field, SubmitArea } from "@omelora/sunrise/forms";
import { sendCode, useCode as checkCodeAction } from "@/app/signin/actions";

/** Enter the six-digit code. Used for signing in and for registering a club. */
export function CodeForm({ email, next, onChangeEmail, onDone, inForm }: { email: string; next: string; onChangeEmail?: () => void; /** The code was right, and they're on their way. */ onDone?: () => void; /** Match the form page around it. */ inForm?: boolean }) {
  const [code, setCode] = useState("");
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [going, setGoing] = useState(false);
  const [busy, start] = useTransition();

  const submit = (value: string) => start(async () => {
    setNote(null);
    const result = await checkCodeAction(email, value, next).catch(() => ({ error: "We couldn't verify your code. Please try again.", go: undefined }));
    if (result.go) { setGoing(true); onDone?.(); window.location.assign(result.go); } else setNote({ text: result.error ?? "", error: true });
  });

  const box = { name: "code", inputMode: "numeric" as const, autoComplete: "one-time-code", autoFocus: true, placeholder: "000-000", required: true, value: code.length > 3 ? `${code.slice(0, 3)}-${code.slice(3)}` : code,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => { const digits = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(digits); if (digits.length === 6 && !busy) submit(digits); } };
  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); submit(code); }}>
      {inForm ? <div><Field label="Six-digit code" error={note?.error ? note.text : undefined} caption={note?.error ? undefined : note?.text}>{(p) => <input {...p} {...box} />}</Field><SubmitArea label="Confirm" busyLabel="Checking…" busy={busy || going} /></div> : <>
        <Input label="Six-digit code" className="!h-16 text-center !text-3xl font-semibold tabular-nums tracking-[0.3em]" error={note?.error} hint={note?.text} {...box} />
        <Button type="submit" size="lg" className="w-full" disabled={busy || going || code.length !== 6}>{busy || going ? "Checking…" : "Continue"}</Button>
      </>}
      <p className="text-base leading-relaxed text-muted-foreground">
        Didn&apos;t receive it? Check your spam folder, or{" "}
        <button type="button" className="font-medium text-link underline underline-offset-4" disabled={busy} onClick={() => start(async () => { const r = await sendCode(email, next).catch(() => ({ error: "We couldn't send a new code. Please check your connection and try again." })); setNote(r.error ? { text: r.error, error: true } : { text: "We sent a new code, which replaces the previous one." }); setCode(""); })}>send a new code</button>
        {onChangeEmail ? <> or <button type="button" className="font-medium text-link underline underline-offset-4" onClick={onChangeEmail}>use another email</button></> : null}.
      </p>
    </form>
  );
}
