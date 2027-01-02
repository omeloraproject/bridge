"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@omelora/sunrise";

/** Lets someone improve approved work. It has to be reviewed again, so it asks first. */
export function Reopen({ id }: { id: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const go = async () => {
    if (!window.confirm("Would you like to make changes? We'll need to review it again before the new version can be published. Your approved hours won't change.")) return;
    setBusy(true); setError("");
    const r = await fetch(`/api/work/${id}/reopen`, { method: "POST" }).catch(() => null);
    if (r?.ok) router.refresh(); else setError((await r?.json().catch(() => null))?.error ?? "We couldn't reopen this. Please try again.");
    setBusy(false);
  };
  return <><Button size="lg" variant="outline" disabled={busy} onClick={go}>{busy ? "Opening…" : "Make changes"}</Button>{error ? <p role="alert" className="w-full text-base text-destructive">{error}</p> : null}</>;
}
