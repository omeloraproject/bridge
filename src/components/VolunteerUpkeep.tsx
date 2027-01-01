"use client";

import { useState } from "react";
import { Button, Notice, ReviewDialog, SectionTitle } from "@omelora/sunrise";
import { loadVolunteerRecord, type VolunteerData } from "@/lib/directorResources";
import { updateResource, useCachedResource, whileSaving } from "@/lib/useCachedResource";
import type { VolunteerRecord, VolunteerRole } from "@/lib/volunteerRecord";

const day = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const dates = (r: VolunteerRole) => r.end ? `${r.start ? day(r.start) : "Start date unknown"} to ${day(r.end)}` : r.start ? `Since ${day(r.start)}` : "Start date unknown";
type Ask = { action: "end-role" | "cancel-sign-up"; id: string; title: string; text: string; keep: string; confirm: string };

/** Someone's roles and sign-ups, with a way to end or cancel each one. Give it a `key` so it starts over for each person. */
export function VolunteerUpkeep({ personId, name }: { personId: string; name: string }) {
  const [problem, setProblem] = useState(""), [ask, setAsk] = useState<Ask | null>(null), [failed, setFailed] = useState(""), [saving, setSaving] = useState(false);
  const { data, setData } = useCachedResource<VolunteerRecord>(`volunteer:${personId}`, () => loadVolunteerRecord(personId), { background: true, onError: () => setProblem("We couldn't load this volunteer's roles. Refresh to try again.") });

  const open = (next: Ask) => { setFailed(""); setAsk(next); };
  const save = async ({ action, id }: Ask) => {
    setSaving(true); setFailed("");
    try {
      const response = await whileSaving(fetch(`/api/admin/volunteers/${personId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, id }) })), body = await response.json();
      if (!response.ok) throw new Error(body.error);
      const next = body as VolunteerRecord;
      setData(next);
      updateResource<VolunteerData>("volunteers", (all) => ({ ...all, members: all.members.map((m) => m.id === personId ? { ...m, role: next.role, status: next.status } : m) }));
      setAsk(null);
    } catch (error) {
      setFailed(error instanceof Error && error.message ? error.message : "We couldn't save this change. Please try again.");
    } finally { setSaving(false); }
  };

  if (problem && !data) return <div className="mt-6"><Notice tone="error">{problem}</Notice></div>;
  if (!data) return <div role="status" aria-label="Loading roles" className="mt-6 h-24 animate-pulse rounded-lg bg-muted" />;
  const current = data.roles.filter((r) => !r.end).length;
  const endText = (r: VolunteerRole) => [
    `${name} will no longer be listed as ${r.role} after today. The role stays in their history.`,
    r.director ? "They will lose director access within a few minutes." : "",
    current === 1 ? "This is their only current role, so they will be listed as inactive." : "",
  ].filter(Boolean).join(" ");
  return (
    <div className="mt-6 space-y-6">
      <section>
        <SectionTitle>Roles</SectionTitle>
        {data.roles.length ? <ul className="mt-2 divide-y divide-border">{data.roles.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><p className="font-medium">{r.position || r.role}</p><p className="text-sm text-muted-foreground">{r.position && r.position !== r.role ? `${r.role}, ` : ""}{r.position && r.position !== r.role ? dates(r).replace(/^S/, "s") : dates(r)}</p></div>
            {r.canEnd ? <Button type="button" variant="outline" size="sm" aria-label={`End role: ${r.position || r.role}`} onClick={() => open({ action: "end-role", id: r.id, title: "End this role?", text: endText(r), keep: "Keep role", confirm: "End role" })}>End role</Button> : null}
          </li>))}</ul> : <p className="mt-2 text-muted-foreground">No roles are on record for this person.</p>}
      </section>
      <section>
        <SectionTitle>Current sign-ups</SectionTitle>
        {data.signUps.length ? <ul className="mt-2 divide-y divide-border">{data.signUps.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="min-w-0 font-medium">{s.activity}</p>
            {s.canCancel ? <Button type="button" variant="outline" size="sm" aria-label={`Cancel sign-up: ${s.activity}`} onClick={() => open({ action: "cancel-sign-up", id: s.id, title: "Cancel this sign-up?", text: `${name} will be taken off "${s.activity}", and the spot will open to another volunteer. Bridge won't notify them, so please let them know.`, keep: "Keep sign-up", confirm: "Cancel sign-up" })}>Cancel sign-up</Button> : null}
          </li>))}</ul> : <p className="mt-2 text-muted-foreground">No activities in progress.</p>}
      </section>
      {ask ? (
        <ReviewDialog title={ask.title} onClose={() => { if (!saving) setAsk(null); }} footer={
          <div className="flex justify-end gap-3 border-t border-border px-6 py-4">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setAsk(null)}>{ask.keep}</Button>
            <Button type="button" variant="primary" disabled={saving} onClick={() => void save(ask)}>{saving ? "Saving…" : ask.confirm}</Button>
          </div>}>
          <p>{ask.text}</p>
          {failed ? <div className="mt-4"><Notice tone="error">{failed}</Notice></div> : null}
        </ReviewDialog>
      ) : null}
    </div>
  );
}
