"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Button, Notice, SectionTitle, Textarea, buttonClasses, textLink } from "@omelora/sunrise";
import { RATINGS, readReviews, RECOMMENDATIONS, RESULTS } from "@/lib/opportunities/ai";
import type { FormState } from "@/lib/clubs/form";

type Asked = { id: string; version: number; title: string; onlyFiles: boolean };
/** Copy a prompt, paste the answer and read it before anything is saved. */
export function AiReview({ works, prompt, download, save }: { works: Asked[]; prompt: string; download: string; save: (ids: string[], text: string) => Promise<FormState> }) {
  const [copied, setCopied] = useState<"" | "yes" | "no">(""), [text, setText] = useState(""), [state, setState] = useState<FormState>(null), [busy, start] = useTransition();
  const read = useMemo(() => (text.trim() ? readReviews(text, works) : null), [text, works]), ids = works.map((w) => w.id);
  const copy = async () => { try { await navigator.clipboard.writeText(prompt); setCopied("yes"); } catch { setCopied("no"); } };
  return <div className="flex flex-col gap-10">
    <section className="flex flex-col gap-4"><SectionTitle>1. Give the assistant the work</SectionTitle>
      <p className="text-base leading-relaxed text-muted-foreground">Copy the instructions into the AI assistant you use, and attach the package. The package has only the work itself. It leaves out names, contact details, files and hours.</p>
      {works.some((w) => w.onlyFiles) ? <Notice tone="warning">{works.filter((w) => w.onlyFiles).map((w) => w.title).join(", ")} {works.filter((w) => w.onlyFiles).length === 1 ? "was" : "were"} sent in as a PDF, which isn&apos;t in the package. Please read {works.filter((w) => w.onlyFiles).length === 1 ? "it" : "them"} yourself.</Notice> : null}
      <div className="flex flex-wrap gap-3"><Button onClick={copy}><span aria-live="polite">{copied === "yes" ? "Instructions copied" : "Copy instructions"}</span></Button><a className={buttonClasses({ variant: "outline" })} href={download} download>Download package</a></div>
      <details className="text-base" open={copied === "no" || undefined}><summary className="cursor-pointer font-medium text-link">Read the instructions</summary><pre tabIndex={0} aria-label="Instructions" className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-muted p-4 font-sans text-sm leading-relaxed">{prompt}</pre></details>
    </section>
    <section className="flex flex-col gap-4"><SectionTitle>2. Paste its answer</SectionTitle>
      <Textarea id="ai-answer" label="The assistant's answer" rows={8} value={text} onChange={(e) => { setText(e.target.value); setState(null); }} placeholder='{ "reviews": [ … ] }' spellCheck={false} />
      {read?.problems.length ? <Notice tone="warning"><ul className="flex flex-col gap-1">{read.problems.map((p) => <li key={p}>{p}</li>)}</ul></Notice> : null}
    </section>
    {read?.reviews.length ? <section className="flex flex-col gap-4"><SectionTitle>3. Check it, then save</SectionTitle>
      <ul className="flex flex-col divide-y divide-border border-y border-border">{read.reviews.map((r) => <li key={r.id} className="flex flex-col gap-3 py-5 text-base">
        <p><Link className={`${textLink} font-semibold`} href={`/review-resources/${r.id}`} target="_blank">{works.find((w) => w.id === r.id)?.title}</Link><span className="text-muted-foreground">, suggests: </span><strong className="font-semibold">{RECOMMENDATIONS[r.recommendation]}</strong></p>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{RATINGS.map(([k, name]) => <div key={k}><dt className="font-medium">{name}: {RESULTS[r.ratings[k].result]}</dt><dd className="break-words text-muted-foreground">{r.ratings[k].notes}</dd></div>)}</dl>
        {([["Corrections", r.corrections], ["Ideas", r.improvements]] as const).map(([name, list]) => list.length ? <div key={name}><p className="font-medium">{name}</p><ul className="list-disc pl-5 text-muted-foreground">{list.map((c, i) => <li key={i} className="break-words">{c}</li>)}</ul></div> : null)}
        {r.feedback ? <div><p className="font-medium">Suggested feedback</p><p className="whitespace-pre-line break-words text-muted-foreground">{r.feedback}</p></div> : null}
      </li>)}</ul>
      {state?.ok ? null : <><p className="text-base text-muted-foreground">Saving only keeps these as notes for directors. Volunteers won&apos;t see them, and you still make every decision.</p>
        <Button className="self-start" disabled={busy} onClick={() => start(async () => setState(await save(ids, text)))}>{busy ? "Saving…" : "Save suggestions"}</Button></>}
    </section> : null}
    {state?.error ? <Notice tone="error">{state.error}</Notice> : state?.ok ? <Notice tone="success">{state.ok}</Notice> : null}
  </div>;
}
