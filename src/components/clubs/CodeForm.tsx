"use client";
import { useState, useTransition } from "react";
import { Button, Input } from "@omelora/sunrise";
import { sendCode, useCode as checkCodeAction } from "@/app/signin/actions";

/** Enter the six-digit code. Used for signing in and for registering a club. */
export function CodeForm({ email, next, onChangeEmail }: { email: string; next: string; onChangeEmail?: () => void }) {
  const [code, setCode] = useState("");
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [going, setGoing] = useState(false);
  const [busy, start] = useTransition();

  const submit = (value: string) => start(async () => {
    setNote(null);
    const result = await checkCodeAction(email, value, next).catch(() => ({ error: "We couldn't check your code. Try again.", go: undefined }));
    if (result.go) { setGoing(true); window.location.assign(result.go); } else setNote({ text: result.error ?? "", error: true });
  });

  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); submit(code); }}>
      <Input
        label="Six-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="000-000" required
        className="!h-16 text-center !text-3xl font-semibold tabular-nums tracking-[0.3em]"
        value={code.length > 3 ? `${code.slice(0, 3)}-${code.slice(3)}` : code} error={note?.error} hint={note?.text}
        onChange={(e) => { const digits = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(digits); if (digits.length === 6 && !busy) submit(digits); }}
      />
      <Button type="submit" size="lg" className="w-full" disabled={busy || going || code.length !== 6}>{busy || going ? "Checking…" : "Continue"}</Button>
      <p className="text-base leading-relaxed text-muted-foreground">
        Nothing yet? Check spam, or{" "}
        <button type="button" className="font-medium text-link underline underline-offset-4" disabled={busy} onClick={() => start(async () => { const r = await sendCode(email, next); setNote(r.error ? { text: r.error, error: true } : { text: "We sent a new code. The old one won't work anymore." }); setCode(""); })}>send a new code</button>
        {onChangeEmail ? <> or <button type="button" className="font-medium text-link underline underline-offset-4" onClick={onChangeEmail}>use another email</button></> : null}.
      </p>
    </form>
  );
}
