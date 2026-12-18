"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button, Input, Notice, PageHeader, ReviewPage, Select, Textarea, buttonClasses, textLink } from "@omelora/sunrise";
import { AppShell } from "@/components/AppShell";
import { PROJECT_ACTIVITY_TEMPLATES, type ProjectActivityCategory } from "@/lib/activityTemplates";

type Center = { id: string; name: string; location: string; country: string };
type Partner = { id: string; name: string };
type OpportunitySource = "Project" | "Partnership" | "Internal";
type ActivityForm = {
  source: OpportunitySource;
  partnerId: string;
  applicationUrl: string;
  applicationCredit: boolean; name: string; track: string; projectId: string; description: string; instructions: string; capacity: number; hoursValue: number; startDate: string; endDate: string };
export default function CreateActivityPage() {
  const categories = Object.keys(PROJECT_ACTIVITY_TEMPLATES) as ProjectActivityCategory[];
  const [centers, setCenters] = useState<Center[]>([]), [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [category, setCategory] = useState<ProjectActivityCategory>("Letters");
  const template = useMemo(() => PROJECT_ACTIVITY_TEMPLATES[category], [category]);
  const [form, setForm] = useState<ActivityForm>({ source: "Internal", partnerId: "", applicationUrl: "", applicationCredit: false, name: "", track: "Education", projectId: "", description: "", instructions: template.instructions, capacity: 5, hoursValue: 0, startDate: "", endDate: "" });
  useEffect(() => { fetch("/api/admin/activities").then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error); setCenters(b.centers); setPartners(b.partners || []); }).catch(e => setError(e.message)); }, []);
  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) { setForm(current => ({ ...current, [key]: value })); }
  function chooseCategory(value: ProjectActivityCategory) {
    setCategory(value); const next = PROJECT_ACTIVITY_TEMPLATES[value];
    setForm(current => ({
      ...current,
      instructions: next.instructions,
      applicationCredit: value === "Service evidence" && current.applicationCredit,
    }));
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/admin/activities", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, category }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error);
      setMessage(`“${body.activity.name}” was created as Submitted. Review and approve it before volunteers can sign up.`);
      setForm(current => ({ ...current, name: "", description: "" }));
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <AppShell><ReviewPage width="md"><PageHeader title="Create Activity" />
    {error && <Notice tone="error">{error}</Notice>}{message && <Notice tone="success">{message}</Notice>}
    <form onSubmit={submit} className="space-y-6"><section className="grid gap-4 rounded-xl border border-border p-6 sm:grid-cols-2"><div className="sm:col-span-2"><Input label="Activity name" id="activity-name" required maxLength={200} value={form.name} onChange={e => update("name", e.target.value)} /></div><Select label="Opportunity source" id="opportunity-source"
      value={form.source}
      onChange={e => {
        const source = e.target.value as OpportunitySource;
        setForm(current => ({
          ...current,
          source,
          applicationCredit: source === "Partnership" && current.applicationCredit,
        }));
        if (source === "Partnership") chooseCategory("Service evidence");
      }}>
      <option value="Project">Project</option>
      <option value="Partnership">Partnership</option>
      <option value="Internal">Community</option>
    </Select><Select label="Activity type" id="activity-type" value={category} onChange={e => chooseCategory(e.target.value as ProjectActivityCategory)}>{categories.map(value => <option key={value}>{value}</option>)}</Select><Select label="Track" id="track" value={form.track} onChange={e => update("track", e.target.value)}><option>Education</option><option>Fundraising</option><option>Programs</option></Select><div className="sm:col-span-2"><Select required={form.source === "Project"}
      label={form.source === "Project" ? "Linked project" : "Linked project (optional)"} id="project-optional" value={form.projectId} onChange={e => update("projectId", e.target.value)}><option value="">No associated project</option>{centers.map(center => <option key={center.id} value={center.id}>{center.name} — {[center.location, center.country].filter(Boolean).join(", ")}</option>)}</Select></div><div className="sm:col-span-2"><Select label={form.source === "Partnership" ? "Linked partnership" : "Linked partnership (optional)"}
      id="linked-partnership" required={form.source === "Partnership"}
      value={form.partnerId} onChange={e => update("partnerId", e.target.value)}>
      <option value="">No associated partnership</option>
      {partners.map(partner => <option key={partner.id} value={partner.id}>{partner.name}</option>)}
    </Select></div>
    <div className="sm:col-span-2">
      <Input label="Application URL (optional)" id="application-url" type="url"
        value={form.applicationUrl}
        onChange={e => setForm(current => ({
          ...current,
          applicationUrl: e.target.value,
          applicationCredit: Boolean(e.target.value.trim()) && current.applicationCredit,
        }))} />
    </div>
    {form.source === "Partnership" && category === "Service evidence" && (
      <div className="sm:col-span-2">
        <Select label="Application credit" id="application-credit"
          value={form.applicationCredit ? "yes" : "no"}
          onChange={e => update("applicationCredit", e.target.value === "yes")}>
          <option value="no">No application credit</option>
          {form.applicationUrl.trim() && <option value="yes">One hour with approved application proof</option>}
        </Select>
      </div>
    )}
    <div className="sm:col-span-2"><Textarea label="Description" id="description" required maxLength={5000} rows={4} value={form.description} onChange={e => update("description", e.target.value)} /></div><div className="sm:col-span-2"><Textarea label="Volunteer instructions" id="volunteer-instructions" required maxLength={15000} rows={9} value={form.instructions} onChange={e => update("instructions", e.target.value)} /></div>{template.guideUrl && <p className="text-sm sm:col-span-2">Template source: <a className={textLink} href={template.guideUrl} target="_blank" rel="noreferrer">open current guide</a></p>}</section>
      <section className="grid gap-4 rounded-xl border border-border p-6 sm:grid-cols-2"><Input label="Start date" id="start-date" required type="date" value={form.startDate} onChange={e => update("startDate", e.target.value)} /><Input label="Deadline (optional)" id="deadline" hint="Leave blank for an ongoing activity." type="date" value={form.endDate} onChange={e => update("endDate", e.target.value)} /><Input label="Available spots" id="available-spots" required type="number" min={1} max={1000} step={1} value={form.capacity} onChange={e => update("capacity", Number(e.target.value))} /><Input label={category === "Service evidence" ? "Default hours (not used for service evidence)" : "Hours per completed activity"} id="hours-per-completed-activity" hint="For letters, Bridge uses 3 letters = 1 hour. Service evidence uses volunteer-requested hours. Photo proof uses the configured hours." required type="number" min={0} max={1000} step="0.01" value={form.hoursValue} onChange={e => update("hoursValue", Number(e.target.value))} /></section>
      <div className="flex gap-3"><Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create submitted activity"}</Button><Link href="/review-activities" className={buttonClasses({ variant: "outline" })}>Review activities</Link></div>
    </form></ReviewPage></AppShell>;
}
