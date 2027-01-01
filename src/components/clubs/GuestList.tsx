"use client";
import { Facts } from "@/components/clubs/Facts";
import { useState } from "react";
import { Button, Choice, ChoiceGroup, Input, SectionTitle, textLink } from "@omelora/sunrise";
import type { GuestChange } from "@/lib/clubs/guests";
import type { GuestLists } from "@/lib/clubs/guests";
import type { FormState } from "@/lib/clubs/form";
import { belongs, heads, headsHere, sheet, type Person, type Unnamed } from "@/lib/clubs/guest-rules";
import { ActionForm, SubmitButton } from "./ActionForm";

type Act = (change: GuestChange) => Promise<FormState>;
type Row = Person & { club: string };

/** Everyone coming, with a name for each ticket. A club sees its own people. Staff see every club's. */
export function GuestList({ lists, act, everyClub = false, venueForm, canEdit }: { lists: GuestLists; act: Act; everyClub?: boolean; /** The venue has a form everyone signs. */ venueForm: boolean; canEdit: boolean }) {
  const [find, setFind] = useState(""), q = find.trim().toLowerCase();
  const people = lists.flatMap((l) => l.people.map((p) => ({ ...p, club: l.club }))), unnamed = lists.flatMap((l) => l.unnamed.map((u) => ({ ...u, club: l.club }))), unpaid = lists.flatMap((l) => l.unpaid.map((p) => ({ ...p, club: l.club }))), refunded = lists.flatMap((l) => l.refunded);
  const total = lists.reduce((n, l) => n + heads(l), 0), here = lists.reduce((n, l) => n + headsHere(l), 0), left = venueForm ? people.filter((p) => !p.formSignedAt).length : 0, blank = unnamed.reduce((n, u) => n + u.quantity, 0);
  const seen = people.filter((p) => `${p.name} ${p.club} ${p.withMember ?? ""}`.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name)), tickets = unnamed.filter((u) => `${u.buyer} ${u.club}`.toLowerCase().includes(q));
  const about = (p: Row) => <Facts items={[everyClub ? p.club : "", belongs(p), p.grade]} />;
  if (!total && !unpaid.length) return <p className="text-base text-muted-foreground">No guests yet. Names will appear here as people pay.{refunded.length ? ` Refunded: ${refunded.map((r) => r.buyer).join(", ")}.` : ""}</p>;
  return (
    <div className="flex flex-col gap-9">
      <div className="flex flex-col gap-5">
        <p role="status" className="text-4xl font-semibold tracking-tight">{here} of {total} here</p>
        {left || blank ? <p className="text-base text-muted-foreground">{[left ? `${left} ${left === 1 ? "person still needs" : "people still need"} a signed waiver` : "", blank ? `${blank} ${blank === 1 ? "ticket needs" : "tickets need"} a name` : ""].filter(Boolean).join(". ")}.</p> : null}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end"><div className="min-w-0 flex-1"><Input label={everyClub ? "Find a name or club" : "Find a name"} name="find" type="search" value={find} onChange={(e) => setFind(e.target.value)} /></div>
          {people.length ? <CopyList text={sheet(people.sort((a, b) => a.club.localeCompare(b.club) || a.name.localeCompare(b.name)), true, venueForm)} /> : null}</div>
      </div>

      {seen.length || tickets.length ? <ul className="sr-rows">
        {seen.map((p) => <li key={p.id} className="sr-row items-start">
          <details className="sr-row-main group">
            <summary className="cursor-pointer list-none"><span className={`sr-row-title ${p.arrivedAt ? "text-muted-foreground" : ""}`}>{p.name}</span><span className="sr-row-text">{about(p)}</span>{venueForm ? <span className={`block text-base ${p.formSignedAt ? "text-muted-foreground" : "font-medium"}`}>{p.formSignedAt ? "Waiver signed" : p.minor ? "Awaiting a parent or guardian's signature" : "Waiver not signed"}</span> : null}</summary>
            <About p={p} act={act} venueForm={venueForm} canEdit={canEdit} />
          </details>
          {canEdit ? <span className="sr-row-side"><ActionForm action={() => act({ do: "here", id: p.id, on: !p.arrivedAt })}><SubmitButton size="sm" pending="…" variant={p.arrivedAt ? "ghost" : "secondary"} aria-label={`${p.arrivedAt ? "Undo" : "Check in"} ${p.name}`}>{p.arrivedAt ? "Undo" : "Check in"}</SubmitButton></ActionForm></span> : null}
        </li>)}
        {tickets.map((u) => <Ticket key={u.paymentId} u={u} club={everyClub ? u.club : ""} act={act} canEdit={canEdit} />)}
      </ul> : <p className="text-base text-muted-foreground">No guests match that name.</p>}

      {unpaid.length ? <section className="flex flex-col gap-3">
        <div><SectionTitle>{`Haven't paid (${unpaid.length})`}</SectionTitle><p className="mt-1 text-base text-muted-foreground">These guests started registering but haven&apos;t paid, so they don&apos;t have a ticket yet.</p></div>
        <ul className="sr-rows">{unpaid.map((p) => <li key={p.id} className="sr-row"><span className="sr-row-main"><span className="sr-row-title">{p.name}</span><span className="sr-row-text">{about(p)}</span></span><span className="sr-row-side text-base"><Reach p={p} /></span></li>)}</ul>
      </section> : null}
      {refunded.length ? <p className="text-base text-muted-foreground">Refunded: {refunded.map((r) => r.buyer).join(", ")}.</p> : null}
    </div>
  );
}

const Reach = ({ p }: { p: Person }) => p.phone ? <a className={textLink} href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a> : p.email ? <a className={textLink} href={`mailto:${p.email}`}>{p.email}</a> : null;

function About({ p, act, venueForm, canEdit }: { p: Person; act: Act; venueForm: boolean; canEdit: boolean }) {
  return (
    <div className="mt-4 flex max-w-md flex-col gap-5 pb-3 text-base">
      <div className="flex flex-col gap-1">{p.email ? <a className={`${textLink} break-all`} href={`mailto:${p.email}`}>{p.email}</a> : null}{p.phone ? <a className={textLink} href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a> : null}{p.minor ? <span className="text-muted-foreground">Under 18</span> : null}{venueForm && p.formSignedBy ? <span className="text-muted-foreground">Waiver marked as signed by {p.formSignedBy}</span> : null}</div>
      {canEdit && venueForm ? <ActionForm action={() => act({ do: "form", id: p.id, on: !p.formSignedAt })}><SubmitButton className="self-start" size="sm" variant="outline">{p.formSignedAt ? "Mark waiver as unsigned" : "Mark waiver as signed"}</SubmitButton></ActionForm> : null}
      {canEdit ? <details><summary className="cursor-pointer font-medium text-link">Edit details</summary><Name id={p.id} act={act} start={p} button="Save" /></details> : null}
    </div>
  );
}

function Ticket({ u, club, act, canEdit }: { u: Unnamed; club: string; act: Act; canEdit: boolean }) {
  return (
    <li className="sr-row items-start">
      <span className="sr-row-main"><span className={`sr-row-title ${u.here ? "text-muted-foreground" : ""}`}>{u.buyer}</span><span className="sr-row-text"><Facts items={[club, u.quantity === 1 ? "Paid for 1 ticket that needs a guest name" : `Paid for ${u.quantity} tickets that need guest names`]} /></span>
        {canEdit ? <details className="mt-2"><summary className="cursor-pointer text-base font-medium text-link">Add a name</summary><Name key={u.quantity} id={u.paymentId} act={act} button="Add guest" /></details> : null}</span>
      {canEdit ? <span className="sr-row-side"><ActionForm action={() => act({ do: "line", id: u.lineId, on: !u.here })}><SubmitButton size="sm" pending="…" variant={u.here ? "ghost" : "secondary"} aria-label={`${u.here ? "Undo" : "Check in"} ${u.buyer}`}>{u.here ? "Undo" : "Check in"}</SubmitButton></ActionForm></span> : null}
    </li>
  );
}

function Name({ id, act, start, button }: { id: string; act: Act; start?: Person; button: string }) {
  const [member, setMember] = useState<boolean | null>(start?.member ?? null);
  const save = async (_: FormState, form: FormData) => act({ do: start ? "rename" : "name", id, firstName: String(form.get("firstName") ?? ""), lastName: String(form.get("lastName") ?? ""), member, withMember: String(form.get("withMember") ?? "") });
  return (
    <ActionForm className="mt-4 max-w-md" action={save}>
      <div className="grid gap-4 sm:grid-cols-2"><Input label="First name" name="firstName" id={`${id}-first`} defaultValue={start?.firstName} maxLength={60} required /><Input label="Last name" name="lastName" id={`${id}-last`} defaultValue={start?.lastName} maxLength={60} required /></div>
      <ChoiceGroup legend="Club member?" columns={2}><Choice name="member" checked={member === true} onChange={() => setMember(true)}>Member</Choice><Choice name="member" checked={member === false} onChange={() => setMember(false)}>Friend or family</Choice></ChoiceGroup>
      {member === false ? <Input label="Which member are they attending with?" name="withMember" id={`${id}-with`} defaultValue={start?.withMember ?? ""} maxLength={80} /> : null}
      <SubmitButton className="self-start" size="sm">{button}</SubmitButton>
    </ActionForm>
  );
}

function CopyList({ text }: { text: string }) {
  const [copied, setCopied] = useState("");
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied("Copied"); } catch { setCopied("Couldn't copy"); } setTimeout(() => setCopied(""), 2500); };
  return <Button variant="outline" onClick={copy}><span aria-live="polite">{copied || "Copy for a spreadsheet"}</span></Button>;
}
