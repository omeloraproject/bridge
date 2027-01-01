"use client";
import { useMemo, useState } from "react";
import { Button, DataCell, DataRow, DataTable, Notice, PageHeader, ReviewPage, SearchInput, SectionCard, SectionTitle, SegmentedControl, StatCard, StatusBadge, TableSkeleton } from "@omelora/sunrise";
import { AppShell } from "@/components/AppShell";
import { VolunteerUpkeep } from "@/components/VolunteerUpkeep";
import { loadVolunteers } from "@/lib/directorResources";
import { useCachedResource } from "@/lib/useCachedResource";

/** Drawing all 3,000 names at once makes the page stick. */
const PAGE = 100;
export default function VolunteersPage() {
  const [error, setError] = useState(""), [query, setQuery] = useState(""), [selected, setSelected] = useState<string>(""), [shown, setShown] = useState(PAGE);
  const { data } = useCachedResource("volunteers", loadVolunteers, { background: true, onError: (e) => setError(e instanceof Error ? e.message : "Unable to load volunteer data.") });
  const [filter, setFilter] = useState("All");
  const members = useMemo(() => data?.members.filter(m => (filter === "All" || (filter === "Active" ? m.active : !m.active)) && `${m.name} ${m.role} ${m.country}`.toLowerCase().includes(query.toLowerCase())) ?? [], [data, query, filter]);
  const member = data?.members.find(m => m.id === selected) || null;
  return <AppShell><ReviewPage><PageHeader title="Volunteers" />{error && <Notice tone="error">{error}</Notice>}{!data ? !error && <TableSkeleton /> : <><section className="grid gap-4 sm:grid-cols-3">
      <StatCard label="Total members" value={data.metrics.totalVolunteers} />
      <StatCard label="Active members" value={data.metrics.activeVolunteers} hint={`Approved work since ${data.cutoff}`} />
      <StatCard label="Approved hours" value={data.metrics.approvedHours.toFixed(1)} />
    </section><section className="grid gap-6 lg:grid-cols-[1fr_1.25fr]"><SectionCard className="min-w-0"><SectionTitle>Volunteer directory</SectionTitle><div className="mt-4"><SearchInput aria-label="Search volunteers" placeholder="Search name, role, or country" value={query} onChange={e => { setQuery(e.target.value); setShown(PAGE); }} /></div><SegmentedControl className="mt-4" options={["All", "Active", "Inactive"].map(value => ({ value, label: value }))} value={filter} onValueChange={value => { setFilter(value); setShown(PAGE); }} /><div className="mt-4 max-h-128 space-y-2 overflow-auto">{members.slice(0, shown).map(m => <button key={m.id} onClick={() => setSelected(m.id)} className={`w-full rounded-xl border p-3 text-left ${selected === m.id ? "border-primary bg-primary-soft" : "border-input hover:bg-muted"}`}><span className="block font-medium">{m.name}</span><span className="text-sm text-muted-foreground">{m.role} · {m.approvedHours.toFixed(2)} approved hours {m.active ? "· Active" : ""}</span></button>)}{members.length > shown && <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setShown(shown + PAGE)}>Show more ({(members.length - shown).toLocaleString("en-US")} left)</Button>}</div></SectionCard><SectionCard className="min-w-0">{member ? <><SectionTitle>{member.name}</SectionTitle><p className="mt-1 text-sm text-muted-foreground">{member.role} · {member.country || "Country not recorded"} · {member.status}</p><div className="mt-4 grid grid-cols-2 gap-3"><StatCard label="Approved hours" value={member.approvedHours.toFixed(2)} /><StatCard label="Pending requests" value={member.pending} /></div><div className="mt-5"><DataTable headers={["Activity", "Hours", "Status", "Date"]}>{member.hours.map(h => <DataRow key={h.id}><DataCell>{h.activity}</DataCell><DataCell>{h.hours ?? "—"}</DataCell><DataCell><StatusBadge status={h.status} /></DataCell><DataCell muted className="whitespace-nowrap">{h.date?.slice(0,10)}</DataCell></DataRow>)}</DataTable></div><VolunteerUpkeep key={member.id} personId={member.id} name={member.name} /></> : <p className="text-muted-foreground">Choose a member to view their hours history.</p>}</SectionCard></section></>}</ReviewPage></AppShell>;
}
