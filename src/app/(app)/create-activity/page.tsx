"use client";
import { useState } from "react";
import Link from "next/link";
import { Button, Input, Notice, PageHeader, ReviewPage, Select, Textarea, buttonClasses, textLink } from "@omelora/sunrise";
import { loadActivityChoices } from "@/lib/directorResources";
import { clearResourceCache, useCachedResource } from "@/lib/useCachedResource";
import { PROJECT_ACTIVITY_TEMPLATES, type ProjectActivityCategory } from "@/lib/activityTemplates";

type Source = "Project" | "Partnership" | "Internal";
const CATEGORIES = Object.keys(PROJECT_ACTIVITY_TEMPLATES) as ProjectActivityCategory[];
/** How hours are worked out for the types that don't use a set number. */
const HOURS_NOTE: Partial<Record<ProjectActivityCategory, string>> = {
  Letters: "Volunteers earn 1 hour for every 3 letters.",
  "Service evidence": "Volunteers request the hours they worked, and a director approves them.",
};
const blank = (category: ProjectActivityCategory = "Letters", source: Source = "Internal") => ({
  source, category, partnerId: "", projectId: "", applicationUrl: "", applicationCredit: false, name: "", track: "Education", description: "",
  instructions: PROJECT_ACTIVITY_TEMPLATES[category].instructions as string, capacity: 5, hoursValue: 0, startDate: "", endDate: "", location: "", time: "",
});

export default function CreateActivityPage() {
  const [form, setForm] = useState(() => blank());
  const [error, setError] = useState(""), [created, setCreated] = useState(""), [busy, setBusy] = useState(false);
  const { data: choices } = useCachedResource("create-activity", loadActivityChoices, { background: true, onError: (e) => setError(e instanceof Error ? e.message : "Unable to load eligible projects.") });
  const centers = choices?.centers ?? [], partners = choices?.partners ?? [], guideUrl = PROJECT_ACTIVITY_TEMPLATES[form.category].guideUrl, hoursNote = HOURS_NOTE[form.category];
  const set = (change: Partial<typeof form>) => { setCreated(""); setForm((current) => ({ ...current, ...change })); };
  const setCategory = (category: ProjectActivityCategory) => set({ category, instructions: PROJECT_ACTIVITY_TEMPLATES[category].instructions, ...(category === "Service evidence" ? {} : { applicationCredit: false }) });

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setCreated("");
    try {
      const response = await fetch("/api/admin/activities", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, ...(form.category === "Service Day" ? {} : { location: "", time: "" }), hoursValue: hoursNote ? 0 : form.hoursValue }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error);
      clearResourceCache("activities");
      // An empty form, so selecting the button twice can't create it twice.
      setForm(blank());
      setCreated(body.activity.name);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  const project = <Select label={form.source === "Project" ? "Project" : "Linked project (optional)"} id="linked-project" required={form.source === "Project"} value={form.projectId} onChange={(e) => set({ projectId: e.target.value })}>
    <option value="">{form.source === "Project" ? "Select a project" : "No associated project"}</option>{centers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
  </Select>;
  const partner = <Select label={form.source === "Partnership" ? "Partner" : "Linked partner (optional)"} id="linked-partnership" required={form.source === "Partnership"} value={form.partnerId} onChange={(e) => set({ partnerId: e.target.value })}>
    <option value="">{form.source === "Partnership" ? "Select a partner" : "No associated partner"}</option>{partners.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
  </Select>;

  return <ReviewPage width="md"><PageHeader title="Create Activity" />
    <form onSubmit={submit} className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Input label="Activity name" id="activity-name" required maxLength={200} value={form.name} onChange={(e) => set({ name: e.target.value })} /></div>
        <Select label="Activity type" id="activity-type" value={form.category} onChange={(e) => setCategory(e.target.value as ProjectActivityCategory)}>{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</Select>
        <Select label="Track" id="track" value={form.track} onChange={(e) => set({ track: e.target.value })}><option>Education</option><option>Fundraising</option><option>Programs</option></Select>
        <Select label="Organized with" id="opportunity-source" value={form.source} onChange={(e) => { const source = e.target.value as Source; set({ source, applicationCredit: false }); if (source === "Partnership") setCategory("Service evidence"); }}>
          <option value="Internal">Our community</option><option value="Project">One of our projects</option><option value="Partnership">A partner</option>
        </Select>
        {form.source === "Project" ? project : form.source === "Partnership" ? partner : null}
        <div className="sm:col-span-2"><Textarea label="Description" id="description" required maxLength={5000} rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} /></div>
        <div className="flex flex-col gap-2 sm:col-span-2"><Textarea label="Volunteer instructions" id="volunteer-instructions" required maxLength={15000} rows={5} value={form.instructions} onChange={(e) => set({ instructions: e.target.value })} />{guideUrl ? <p className="text-base"><a className={textLink} href={guideUrl} target="_blank" rel="noreferrer">Read the guide for {form.category.toLowerCase()}</a></p> : null}</div>
        <Input label="Start date" id="start-date" required type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
        <Input label="Deadline (optional)" id="deadline" type="date" min={form.startDate || undefined} value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
        {form.category === "Service Day" ? <>
          <Input label="Time" id="activity-time" required maxLength={100} placeholder="10 AM to 1 PM" value={form.time} onChange={(e) => set({ time: e.target.value })} />
          <Input label="Location" id="activity-location" required maxLength={200} value={form.location} onChange={(e) => set({ location: e.target.value })} />
        </> : null}
        <Input label="Available spots" id="available-spots" required type="number" min={1} max={1000} step={1} value={form.capacity} onChange={(e) => set({ capacity: Number(e.target.value) })} />
        {hoursNote ? <p className="self-end pb-2 text-base text-muted-foreground">{hoursNote}</p> : <Input label="Hours for completing it" id="hours-per-completed-activity" required type="number" min={0.25} max={1000} step="0.01" value={form.hoursValue || ""} onChange={(e) => set({ hoursValue: Number(e.target.value) })} />}
      </div>
      <details className="text-base"><summary className="w-fit cursor-pointer font-medium text-link">More options</summary>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {form.source === "Project" ? null : project}{form.source === "Partnership" ? null : partner}
          <div className="sm:col-span-2"><Input label="Application link (optional)" id="application-url" hint="If volunteers also need to apply on another website." type="url" value={form.applicationUrl} onChange={(e) => set({ applicationUrl: e.target.value, ...(e.target.value.trim() ? {} : { applicationCredit: false }) })} /></div>
          {form.source === "Partnership" && form.category === "Service evidence" && form.applicationUrl.trim() ? <div className="sm:col-span-2"><Select label="Hours for applying" id="application-credit" value={form.applicationCredit ? "yes" : "no"} onChange={(e) => set({ applicationCredit: e.target.value === "yes" })}><option value="no">None</option><option value="yes">1 hour, with proof of the application</option></Select></div> : null}
        </div>
      </details>
      <div role="status">{error ? <Notice tone="error">{error}</Notice> : created ? <Notice tone="success">&ldquo;{created}&rdquo; has been created. <Link className={textLink} href="/review-activities?status=Submitted">Review and approve it</Link> so that volunteers can sign up.</Notice> : null}</div>
      <div className="flex flex-wrap gap-3"><Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create activity"}</Button><Link href="/review-activities?status=Submitted" className={buttonClasses({ variant: "outline" })}>Review activities</Link></div>
    </form></ReviewPage>;
}
