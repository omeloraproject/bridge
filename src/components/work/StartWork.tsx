"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@omelora/sunrise";

type Topic = { id: string; code: string | null; title: string; detail: string; left: number };

/** Pick an assignment, or bring an idea. */
export function StartWork({ claimId, base, topics, own, quiet }: { claimId: string; base: string; topics: Topic[]; own: string; quiet: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState<string | null>(null), [error, setError] = useState("");
  const start = async (topicId: string) => {
    setBusy(topicId); setError("");
    try {
      const r = await fetch("/api/work", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ claimId, topicId }) }), b = await r.json();
      if (!r.ok) throw new Error(b.error);
      router.push(`${base}/work/${b.id}`);
    } catch (e) { setBusy(null); setError((e instanceof Error && e.message) || "We couldn't start this assignment. Please try again."); router.refresh(); }
  };
  const free = topics.filter((t) => t.left > 0);
  return (
    <div className="flex flex-col gap-4">
      {free.length ? <ul className="flex flex-col divide-y divide-border border-y border-border">{free.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4"><div className="min-w-0 flex-1 basis-64"><p className="text-base font-semibold">{t.title}</p><p className="text-base leading-relaxed text-muted-foreground">{t.detail}</p></div>
          <Button variant="outline" size="sm" disabled={busy !== null} aria-label={`Choose ${t.title}`} onClick={() => start(t.id)}>{busy === t.id ? "Opening…" : "Choose"}</Button></li>
      ))}</ul> : topics.length ? <p className="text-base text-muted-foreground">Every suggested topic has been taken for now, but you&apos;re welcome to bring your own.</p> : null}
      <Button className="self-start" size="lg" variant={quiet ? "outline" : "primary"} disabled={busy !== null} onClick={() => start("")}>{busy === "" ? "Opening…" : own}</Button>
      {error ? <p role="alert" className="text-base text-destructive">{error}</p> : null}
    </div>
  );
}
