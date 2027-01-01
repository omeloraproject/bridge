"use client";
import { Facts } from "@/components/clubs/Facts";
import { useState, useTransition } from "react";
import { Badge, Button, Notice, Select } from "@omelora/sunrise";
import { recommend, type Answers, type Idea } from "@/lib/clubs/catalog";
import { DATE_LABEL, GOAL_CENTS, tightTiming, type Days } from "@/lib/clubs/commit";
import { dollars, KIND_LABEL } from "@/lib/clubs/domain";
import { DayPicker } from "@/components/clubs/DayPicker";
import { start } from "../actions";

export function IdeaPicker({ team, project, ideas, known, notes, canStart, days, day, planned }: { team: string; project: string; ideas: Idea[]; known: Pick<Answers, "phones" | "audience">; notes: Record<string, string>; canStart: boolean; days: Days[]; day: string; planned: string }) {
  const [a, setA] = useState<Answers>({ weeks: null, venue: null, effort: null, ...known });
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [date, setDate] = useState(planned);
  const [busy, run] = useTransition();
  const ranked = recommend(ideas, a);
  const answered = Object.values(a).some((v) => v !== null);
  const set = (change: Partial<Answers>) => setA((old) => ({ ...old, ...change }));

  return (
    <>
      <section aria-label="Your plans" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="When are you planning to hold it?" name="weeks" value={a.weeks ?? ""} onChange={(e) => set({ weeks: e.target.value ? Number(e.target.value) : null })}><option value="">Not sure</option><option value="1">In a week</option><option value="2">In 2 weeks</option><option value="4">In a month</option><option value="8">In 2 months</option></Select>
        <Select label="Where will it take place?" name="venue" value={a.venue ?? ""} onChange={(e) => set({ venue: (e.target.value || null) as Answers["venue"] })}><option value="">Not sure</option><option value="school">At school</option><option value="any">Anywhere</option><option value="none">No venue</option></Select>
        <Select label="How many people do you expect?" name="audience" value={a.audience ?? ""} onChange={(e) => set({ audience: (e.target.value || null) as Answers["audience"] })}><option value="">Not sure</option><option value="small">Under 50</option><option value="medium">50 to 200</option><option value="large">More than 200</option></Select>
        <Select label="How much time do you have?" name="effort" value={a.effort ?? ""} onChange={(e) => set({ effort: (e.target.value || null) as Answers["effort"] })}><option value="">Any amount</option><option value="easy">Keep it simple</option></Select>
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
                  {reasons.length || cautions.length ? <span className="sr-row-text"><Facts items={[...reasons, ...cautions]} /></span> : null}
                </span>
                <span className="sr-row-side hidden text-right sm:block">{KIND_LABEL[idea.kind]}</span>
              </button>
              {isOpen ? (
                <div id={`idea-${idea.key}`} className="pb-7">
                  <dl className="grid gap-5 text-base leading-relaxed sm:grid-cols-2 [&_dt]:text-muted-foreground">
                    <div><dt>What you&apos;ll need</dt><dd><ul className="list-disc pl-5">{idea.needs.map((n) => <li key={n}>{n}</li>)}</ul></dd></div>
                    <div><dt>Costs to expect</dt><dd>{idea.costs}</dd></div>
                    <div><dt>Time and effort</dt><dd>About {idea.weeks} {idea.weeks === 1 ? "week" : "weeks"}. {idea.effort}.</dd></div>
                    {idea.price ? <div><dt>What clubs usually charge</dt><dd>{idea.price}. Aim to raise about {dollars(GOAL_CENTS)} after costs.</dd></div> : null}
                    {idea.approval ? <div><dt>What we&apos;ll review</dt><dd>{idea.approval}</dd></div> : null}
                    {notes[idea.key] ? <div><dt>Note from us</dt><dd>{notes[idea.key]}</dd></div> : null}
                  </dl>
                  {canStart ? <form className="mt-6 flex flex-col items-start gap-4" onSubmit={(e) => { e.preventDefault(); run(async () => { setError(""); const r = await start(team, project, idea.key, date); if (r?.error) setError(r.error); }); }}>
                    {days.length ? <div className="w-full max-w-md"><DayPicker id={`date-${idea.key}`} days={days} label={DATE_LABEL[idea.kind]} value={date} onChange={setDate} hint="You can change this later." /></div> : null}
                    {tightTiming(idea, date, day) ? <Notice tone="warning">{tightTiming(idea, date, day)}</Notice> : null}
                    <Button type="submit" size="lg" disabled={busy}>{busy ? "Starting…" : "Start with this"}</Button>
                  </form> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
