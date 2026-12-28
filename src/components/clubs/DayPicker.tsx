"use client";
import { useState } from "react";
import { Choice, ChoiceGroup, Input } from "@omelora/sunrise";
import { daysText, inDays, type Days } from "@/lib/clubs/commit";

/** Pick a month, then a day in it. With one month open, it's just the day. */
export function DayPicker({ id, name, days, label, value, onChange, hint }: { id: string; name?: string; days: Days[]; label: string; value: string; onChange: (date: string) => void; hint?: string }) {
  const [picked, setPicked] = useState(() => days.find((d) => inDays(value, [d]))?.name ?? "");
  const round = days.length === 1 ? days[0] : days.find((d) => d.name === picked);
  return (
    <div className="flex flex-col gap-5">
      {days.length > 1 ? <ChoiceGroup legend="Which month?" columns={2}>
        {days.map((d) => <Choice key={d.name} name={`${id}-month`} value={d.name} required checked={picked === d.name} onChange={() => { setPicked(d.name); if (!inDays(value, [d])) onChange(""); }}>{d.name}</Choice>)}
      </ChoiceGroup> : null}
      {round ? <Input id={id} name={name} label={label} type="date" min={round.from} max={round.to} required value={value} onChange={(e) => onChange(e.target.value)} hint={`From ${daysText([round])}.${hint ? ` ${hint}` : ""}`} /> : null}
    </div>
  );
}
