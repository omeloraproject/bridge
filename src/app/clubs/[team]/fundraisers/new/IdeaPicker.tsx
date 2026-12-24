"use client";
import { useState, useTransition } from "react";
import { Badge, Button, Notice, Select } from "@omelora/sunrise";
import { recommend, type Answers, type Idea } from "@/lib/clubs/catalog";
import { KIND_LABEL } from "@/lib/clubs/domain";
import { start } from "../actions";

export function IdeaPicker({ team, project, ideas, known, notes, canStart }: { team: string; project: string; ideas: Idea[]; known: Pick<Answers, "phones" | "audience">; notes: Record<string, string>; canStart: boolean }) {
  const [a, setA] = useState<Answers>({ weeks: null, venue: null, effort: null, ...known });
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, run] = useTransition();
  const ranked = recommend(ideas, a);
  const answered = Object.values(a).some((v) => v !== null);
  const set = (change: Partial<Answers>) => setA((old) => ({ ...old, ...change }));

  return (
    <>
      <section aria-label="Your situation" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="How soon?" name="weeks" value={a.weeks ?? ""} onChange={(e) => set({ weeks: e.target.value ? Number(e.target.value) : null })}><option value="">Not sure</option><option value="1">In a week</option><option value="2">In 2 weeks</option><option value="4">In a month</option><option value="8">In 2 months</option></Select>
        <Select label="Where?" name="venue" value={a.venue ?? ""} onChange={(e) => set({ venue: (e.target.value || null) as Answers["venue"] })}><option value="">Not sure</option><option value="school">At school</option><option value="any">Anywhere</option><option value="none">No venue</option></Select>
        <Select label="How many people?" name="audience" value={a.audience ?? ""} onChange={(e) => set({ audience: (e.target.value || null) as Answers["audience"] })}><option value="">Not sure</option><option value="small">Under 50</option><option value="medium">50 to 200</option><option value="large">More than 200</option></Select>
        <Select label="How much work?" name="effort" value={a.effort ?? ""} onChange={(e) => set({ effort: (e.target.value || null) as Answers["effort"] })}><option value="">Any amount</option><option value="easy">Keep it easy</option></Select>
      </section>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ul className="sr-rows">
        {ranked.map(({ idea, reasons, cautions, score }, i) => {
          const isOpen = open === idea.key;
          return (
            <li key={idea.key}>
              <button type="button" className="sr-row w-full cursor-pointer text-left" aria-expanded={isOpen} aria-controls={`idea-${idea.key}`} onClick={() => setOpen(isOpen ? null : idea.key)}>
                <span className="sr-row-main">
                  <span className="sr-row-title flex flex-wrap items-center gap-2">{idea.name}{answered && i === 0 && score > (ranked[1]?.score ?? 0) ? <Badge variant="primary">Best fit</Badge> : null}</span>
                  <span className="sr-row-text">{idea.summary}</span>
                  {reasons.length || cautions.length ? <span className="sr-row-text">{[...reasons, ...cautions].join(" · ")}</span> : null}
                </span>
                <span className="sr-row-side hidden text-right sm:block">{KIND_LABEL[idea.kind]}</span>
              </button>
              {isOpen ? (
                <div id={`idea-${idea.key}`} className="pb-7">
                  <dl className="grid gap-5 text-base leading-relaxed sm:grid-cols-2 [&_dt]:text-muted-foreground">
                    <div><dt>What you&apos;ll need</dt><dd><ul className="list-disc pl-5">{idea.needs.map((n) => <li key={n}>{n}</li>)}</ul></dd></div>
                    <div><dt>Costs to expect</dt><dd>{idea.costs}</dd></div>
                    <div><dt>Time and effort</dt><dd>About {idea.weeks} {idea.weeks === 1 ? "week" : "weeks"}. {idea.effort}.</dd></div>
                    {idea.price ? <div><dt>What clubs usually charge</dt><dd>{idea.price}</dd></div> : null}
                    {idea.approval ? <div><dt>We&apos;ll check before approving</dt><dd>{idea.approval}</dd></div> : null}
                    {notes[idea.key] ? <div><dt>Note from us</dt><dd>{notes[idea.key]}</dd></div> : null}
                  </dl>
                  {canStart ? <Button className="mt-6" size="lg" disabled={busy} onClick={() => run(async () => { setError(""); const r = await start(team, project, idea.key); if (r?.error) setError(r.error); })}>{busy ? "Starting…" : "Start with this"}</Button> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
