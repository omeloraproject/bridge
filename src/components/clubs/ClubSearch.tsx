"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@omelora/sunrise";

type Known = { id: string; name: string; location: string };
const MOST = 8;

/** Type a club's name. Pick one we know from the suggestions, or keep typing to add a new one. */
export function ClubSearch({ id, clubs }: { id: string; clubs: Known[] }) {
  const [text, setText] = useState(""), list = useId(), box = useRef<HTMLDivElement>(null);
  // Ready for the next club once a link is made.
  useEffect(() => { const form = box.current?.closest("form"), clear = () => setText(""); form?.addEventListener("reset", clear); return () => form?.removeEventListener("reset", clear); }, []);
  const label = (c: Known) => (c.location ? `${c.name}, ${c.location}` : c.name), typed = text.trim().toLowerCase();
  const picked = clubs.find((c) => label(c).toLowerCase() === typed) ?? clubs.find((c) => c.name.toLowerCase() === typed);
  // The browser draws the suggestions, so it only gets the few that match.
  const words = typed.split(/\s+/).filter(Boolean), found = typed && !picked ? clubs.filter((c) => words.every((w) => label(c).toLowerCase().includes(w))).slice(0, MOST) : [];
  return (
    <div ref={box}>
      <Input label="Club name" id={id} name="name" required maxLength={160} autoComplete="off" list={list} value={text} onChange={(e) => setText(e.target.value)} />
      <datalist id={list}>{found.map((c) => <option key={c.id} value={label(c)} />)}</datalist>
      <input type="hidden" name="teamId" value={picked?.id ?? ""} />
      <p role="status" className="mt-1.5 text-base text-muted-foreground">{!typed ? "Start typing to find a club we know, or enter a new one." : picked ? "We already know this club." : found.length ? `${found.length === MOST ? "Several clubs match" : found.length === 1 ? "One club matches" : `${found.length} clubs match`}. Select one, or keep typing to add a new club.` : "This will be added as a new club."}</p>
    </div>
  );
}
