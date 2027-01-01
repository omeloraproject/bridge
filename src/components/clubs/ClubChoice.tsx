"use client";
import { useState } from "react";
import { Select } from "@omelora/sunrise";
import type { Club } from "@/lib/clubs/records";

const option = (c: Club) => <option key={c.id} value={c.id}>{c.name}{c.location ? `, ${c.location}` : ""}</option>;
/** Which club a registration is for. We usually know, so this states it, and only asks when there's a real question. */
export function ClubChoice({ id, name, known, similar, clubs }: { id: string; name: string; known: Club | null; similar: Club[]; clubs: Club[] }) {
  const [all, setAll] = useState(false), rest = clubs.filter((c) => c.id !== known?.id && !similar.some((s) => s.id === c.id));
  if (!all && !similar.length) return (
    <p className="text-base"><input type="hidden" name="teamId" value={known?.id ?? "new"} />
      {known ? <>Approving gives them access to <strong className="font-semibold">{known.name}</strong>, which we already know.</> : <>We don&apos;t have a club with a similar name, so approving adds a new one.</>} <button type="button" className="font-medium text-link underline underline-offset-2" onClick={() => setAll(true)}>Choose a different club</button></p>
  );
  return (
    <div className="flex max-w-md flex-col gap-2">
      <Select id={`team-${id}`} label="Which club is this?" name="teamId" defaultValue={known?.id ?? (similar.length ? "" : "new")}>
        {similar.length ? <option value="">Select one</option> : null}<option value="new">New club: {name}</option>
        {[...(known ? [known] : []), ...similar, ...(all ? rest : [])].map(option)}
      </Select>
      {all ? null : <button type="button" className="self-start text-base font-medium text-link underline underline-offset-2" onClick={() => setAll(true)}>Show every club</button>}
    </div>
  );
}
