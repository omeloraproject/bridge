"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input } from "@omelora/sunrise";
import { clearResourceCache } from "@/lib/useCachedResource";

/** The same decision as Review Hours, made while the work is open. */
export function HoursDecision({ hoursId, asked, max }: { hoursId: string; asked: number; max: number }) {
  const router = useRouter(), [hours, setHours] = useState(String(asked)), [note, setNote] = useState(""), [busy, setBusy] = useState(""), [error, setError] = useState("");
  const send = async (action: "approve" | "reject") => {
    const n = Number(hours);
    if (action === "approve" && !(n > 0 && n <= max)) return setError(`Enter hours between 0.25 and ${max}.`);
    if (action === "reject" && note.trim().length < 5) return setError("Tell the volunteer why in the note.");
    setBusy(action); setError("");
    try {
      const r = await fetch("/api/hours/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, hoursId, note: note.trim(), ...(action === "approve" ? { hours: n } : {}) }) });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error);
      for (const key of ["hours:Submitted", "hours:Approved", "hours:Rejected", "hours:All"]) clearResourceCache(key);
      router.refresh();
    } catch (e) { setError((e instanceof Error && e.message) || "We couldn't save that. Please try again."); }
    setBusy("");
  };
  return <div className="flex flex-col gap-3">
    <Input id="approve-hours" label="Hours to approve" type="number" min={0.25} max={max} step={0.25} value={hours} onChange={(e) => setHours(e.target.value)} />
    <Input id="hours-note" label="Note about the hours (optional)" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
    <p className="text-sm text-muted-foreground">Bridge emails the volunteer about this decision, the same way it does from Review Hours.</p>
    <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!!busy} onClick={() => send("approve")}>{busy === "approve" ? "Saving…" : "Approve hours"}</Button><Button size="sm" variant="ghost" disabled={!!busy} onClick={() => send("reject")}>{busy === "reject" ? "Saving…" : "Decline hours"}</Button></div>
    {error ? <p role="alert" className="text-base text-destructive">{error}</p> : null}
  </div>;
}
