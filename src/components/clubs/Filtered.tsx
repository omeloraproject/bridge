"use client";
import { useState, type ReactNode } from "react";
import { SegmentedControl } from "@omelora/sunrise";

/** A list with choices above it. The whole list is already here, so choosing one is instant and the page stays where it is. */
export function Filtered({ label, choices, items, start = "", empty }: {
  label: string;
  /** The first one shows everything. Choices that match nothing are left out. */
  choices: { key: string; label: string }[];
  items: { id: string; in: string[]; row: ReactNode }[];
  start?: string;
  empty: string;
}) {
  const [picked, setPicked] = useState(start), size = (key: string) => (key ? items.filter((i) => i.in.includes(key)).length : items.length);
  const shown = choices.filter((c) => !c.key || c.key === picked || size(c.key)), pick = (key: string) => {
    setPicked(key);
    // Keeps the choice when the page is reloaded or its address is shared.
    const url = new URL(window.location.href); if (key) url.searchParams.set("show", key); else url.searchParams.delete("show");
    window.history.replaceState(null, "", url);
  };
  return (
    <div className="flex flex-col gap-4">
      {shown.length > 2 || picked ? <div role="group" aria-label={label}><SegmentedControl options={shown.map((c) => ({ value: c.key, label: `${c.label} ${size(c.key)}` }))} value={picked} onValueChange={pick} /></div> : null}
      {items.length && (!picked || size(picked)) ? <ul className="sr-rows">{items.map((i) => <li key={i.id} hidden={!!picked && !i.in.includes(picked)}>{i.row}</li>)}</ul> : <p className="text-base text-muted-foreground">{empty}</p>}
    </div>
  );
}
