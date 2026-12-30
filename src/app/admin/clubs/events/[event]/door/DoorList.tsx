"use client";
import { useState } from "react";
import { Input } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import type { FormState } from "@/lib/clubs/form";

type Guest = { id: string; name: string; club: string; quantity: number; in: boolean };

export function DoorList({ guests, arrive }: { guests: Guest[]; arrive: (lineId: string, here: boolean) => Promise<FormState> }) {
  const [find, setFind] = useState(""), q = find.trim().toLowerCase(), shown = guests.filter((g) => `${g.name} ${g.club}`.toLowerCase().includes(q));
  const count = (list: Guest[]) => list.reduce((n, g) => n + g.quantity, 0);
  return (
    <div className="flex flex-col gap-5">
      <p role="status" className="text-4xl font-semibold tracking-tight">{count(guests.filter((g) => g.in))} of {count(guests)} here</p>
      <Input label="Find a name or club" name="find" type="search" value={find} onChange={(e) => setFind(e.target.value)} />
      {shown.length ? <ul className="sr-rows">{shown.map((g) => <li key={g.id} className="sr-row">
        <span className="sr-row-main"><span className={`sr-row-title ${g.in ? "text-muted-foreground" : ""}`}>{g.name}</span><span className="sr-row-text">{g.quantity === 1 ? "1 ticket" : `${g.quantity} tickets`} · {g.club}</span></span>
        <span className="sr-row-side"><ActionForm action={() => arrive(g.id, !g.in)}><SubmitButton size="sm" variant={g.in ? "ghost" : "secondary"} aria-label={`${g.in ? "Undo" : "Check in"} ${g.name}`}>{g.in ? "Undo" : "Check in"}</SubmitButton></ActionForm></span>
      </li>)}</ul> : <p className="text-base text-muted-foreground">{guests.length ? "Nobody by that name." : "Nobody has bought a ticket yet."}</p>}
    </div>
  );
}
