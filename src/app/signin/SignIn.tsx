"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { AuthCard, Button, Input, textLink } from "@omelora/sunrise";
import { CodeForm } from "@/components/clubs/CodeForm";
import { APPLY_URL } from "@/lib/links";
import { BRAND } from "@omelora/sunrise/brand";
import { sendCode } from "./actions";

const PHOTO = { src: "/photos/club-table.webp", alt: "Three students at their club's fundraiser table", caption: "Columbia UNICEF at their fall fundraiser" };
const ERRORS: Record<string, string> = {
  Verification: "That code expired or was already used. Enter your email for a new one.",
  AccessDenied: "We couldn't find an account for that email.",
};

/** Only pages on this site, whether we were given a path or a full address. */
function returnTo(raw: string | null) {
  if (!raw) return "/dashboard";
  const path = raw.replace(/^https?:\/\/[^/]+/, "");
  return /^\/(?![/\\])/.test(path) && path !== "/" && !path.startsWith("/signin") ? path : "/dashboard";
}

export function SignIn() {
  const query = useSearchParams();
  const next = returnTo(query.get("callbackUrl"));
  const failed = query.get("error");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(failed ? ERRORS[failed] ?? "Sign-in didn't work. Enter your email for a new code." : "");
  const [busy, start] = useTransition();

  if (sent) return (
    <AuthCard title="Check your email" description={<>We sent a code to <strong className="font-medium text-foreground">{email.trim()}</strong>.</>} image={PHOTO}>
      <CodeForm email={email.trim().toLowerCase()} next={next} onChangeEmail={() => setSent(false)} />
    </AuthCard>
  );
  return (
    <AuthCard title="Welcome back" description="One account for club leaders and volunteers. We'll email you a code, so there's no password." image={PHOTO}
      footer={<>
        <p>Bringing a club? <Link className={textLink} href="/join">Register it here</Link>.</p>
        <p className="mt-1">Want to volunteer? <a className={textLink} href={APPLY_URL} target="_blank" rel="noopener noreferrer">Apply here</a>.</p>
        <p className="mt-1">New here? <a className={textLink} href={`${BRAND.siteUrl}/bridge`}>What is Bridge?</a></p>
      </>}>
      <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); start(async () => { setError(""); const r = await sendCode(email, next); if (r.error) setError(r.error); else setSent(true); }); }}>
        <Input label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={!!error} hint={error || undefined} />
        <Button type="submit" size="lg" className="w-full" disabled={busy || !email.trim()}>{busy ? "Sending…" : "Continue"}</Button>
      </form>
    </AuthCard>
  );
}
