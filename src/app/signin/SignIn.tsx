"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { AuthCard, Button, Input, textLink } from "@omelora/sunrise";
import { CodeForm } from "@/components/clubs/CodeForm";
import { JOIN_URL } from "@/lib/links";
import { BRAND } from "@omelora/sunrise/brand";
import { sendCode } from "./actions";

/** Both use the same account and code. The choice only decides which home opens afterwards. */
const ROLES = [
  { id: "volunteer", title: "Volunteer", text: "Find activities and track your service hours", home: "/dashboard" },
  { id: "club", title: "Club leader or advisor", text: "Plan fundraisers and track your club's progress", home: "/clubs" },
] as const;
type Role = (typeof ROLES)[number]["id"];
const roleFor = (path: string): Role => /^\/(dashboard|start|activities|summary|register|review-resources)\b/.test(path) ? "volunteer" : "club";

const ERRORS: Record<string, string> = {
  Verification: "That code has expired or has already been used. Enter your email address to receive a new one.",
  AccessDenied: "We couldn't find an account for that email.",
};

/** Only pages on this site, whether we were given a path or a full address. */
function returnTo(raw: string | null) {
  if (!raw) return "/dashboard";
  const path = raw.replace(/^https?:\/\/[^/]+/, "");
  return /^\/(?![/\\])/.test(path) && path !== "/" && !path.startsWith("/signin") ? path : "/dashboard";
}

export function SignIn({ canRegister }: { canRegister: boolean }) {
  const query = useSearchParams();
  const asked = returnTo(query.get("callbackUrl"));
  const [role, setRole] = useState<Role>(roleFor(asked));
  // A link to one page still opens that page, unless someone picks the other role.
  const next = role === roleFor(asked) ? asked : ROLES.find((r) => r.id === role)!.home;
  const failed = query.get("error");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(failed ? ERRORS[failed] ?? "We couldn't sign you in. Enter your email address to receive a new code." : "");
  const [busy, start] = useTransition();

  if (sent) return (
    <AuthCard title="Check your email" description={<>We sent a code to <strong className="font-medium text-foreground">{email.trim()}</strong>.</>}>
      <CodeForm email={email.trim().toLowerCase()} next={next} onChangeEmail={() => setSent(false)} />
    </AuthCard>
  );
  return (
    <AuthCard title="Sign in to Bridge" description="We'll email you a sign-in code, so there's no password to remember."
      footer={<div className="text-center">
        {role === "volunteer"
          ? canRegister && asked.startsWith("/start/") ? <p>New here? <Link className={textLink} href={`/register?next=${encodeURIComponent(asked)}`}>Create an account</Link> to join this activity.</p>
            : <p>New volunteer? <a className={textLink} href={JOIN_URL}>Apply here</a>.</p>
          : <p>New club? <Link className={textLink} href="/join">Register here</Link>.</p>}
        <p className="mt-1"><a className={textLink} href={`${BRAND.siteUrl}/bridge`}>What is Bridge?</a></p>
      </div>}>
      <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); start(async () => { setError(""); const r = await sendCode(email, next); if (r.error) return setError(r.error); try { sessionStorage.setItem("bridge:next", next); } catch { /* Storage is off. */ } setSent(true); }); }}>
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">How do you use Bridge?</legend>
          {ROLES.map((r) => (
            <label key={r.id} className="sr-choice">
              <input type="radio" name="role" value={r.id} checked={role === r.id} onChange={() => setRole(r.id)} />
              <span className="font-semibold">{r.title}<small className="font-normal">{r.text}</small></span>
            </label>
          ))}
        </fieldset>
        <Input label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={!!error} hint={error || undefined} />
        <Button type="submit" size="lg" className="w-full" disabled={busy || !email.trim()}>{busy ? "Sending…" : "Continue"}</Button>
      </form>
    </AuthCard>
  );
}
