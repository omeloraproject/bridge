"use client";

import { useState, type FormEvent } from "react";
import { Button, Input } from "@omelora/sunrise";
import { namesTogether } from "@/lib/volunteerShare";
import { useToast } from "@/components/ToastProvider";

/** Where the Executive Director chooses who new volunteer applications go to. */
export function VolunteerDirector({ names, onSaved }: { names: string[]; onSaved: () => void | Promise<void> }) {
  const { push: toast } = useToast();
  const name = namesTogether(names), several = names.length > 1;
  const [open, setOpen] = useState(false), [email, setEmail] = useState(""), [saving, setSaving] = useState(false), [problem, setProblem] = useState("");
  const close = () => { setOpen(false); setEmail(""); setProblem(""); };
  const save = async (to: string) => {
    setSaving(true); setProblem("");
    try {
      const response = await fetch("/api/applications/volunteer-director", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: to }) });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "We couldn't save your Volunteer Director. Please try again.");
      await onSaved(); close(); toast(to ? "Volunteer Director saved" : "New applications will no longer be assigned automatically");
    } catch (error) { setProblem(error instanceof Error ? error.message : "We couldn't save your Volunteer Director. Please try again."); }
    setSaving(false);
  };
  return (
    <section aria-label="Volunteer Director" className="mb-6 text-base">
      <p className="text-muted-foreground">{name ? <>New volunteer applications are assigned to <span className="font-medium text-foreground">{name}</span>, {several ? "who take turns as our Volunteer Directors" : "our Volunteer Director"}.</> : "New volunteer applications aren't assigned to anyone yet."}{" "}
        {open ? null : <button type="button" className="cursor-pointer font-medium text-link hover:underline" onClick={() => setOpen(true)}>{name ? "Change" : "Choose a Volunteer Director"}</button>}</p>
      {open ? <form className="mt-4 flex max-w-xl flex-wrap items-end gap-3" onSubmit={(event: FormEvent) => { event.preventDefault(); void save(email.trim()); }}>
        <div className="w-full min-w-0 sm:w-96"><Input label="Volunteer Director's email" id="volunteer-director" type="text" inputMode="email" autoComplete="off" required autoFocus value={email} onChange={(event) => setEmail(event.target.value)} /></div>
        <Button type="submit" className="mb-0.5" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        <Button type="button" variant="ghost" className="mb-0.5" disabled={saving} onClick={close}>Cancel</Button>
        {name ? <Button type="button" variant="ghost" className="mb-0.5" disabled={saving} onClick={() => void save("")}>Stop assigning</Button> : null}
        <p className={`w-full ${problem ? "text-destructive" : "text-muted-foreground"}`} role={problem ? "alert" : undefined}>{problem || "They'll receive every volunteer application that isn't assigned yet, and one email on any day new ones arrive. To share applications between directors, separate their emails with commas."}</p>
      </form> : null}
    </section>
  );
}
