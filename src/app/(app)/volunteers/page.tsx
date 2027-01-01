"use client";
import { Facts } from "@/components/clubs/Facts";
import { useMemo, useState } from "react";
import { Button, DataCell, DataRow, DataTable, Figures, Notice, PageHeader, ReviewPage, SearchInput, SectionTitle, SegmentedControl, StatusBadge, TableSkeleton, textLink } from "@omelora/sunrise";
import { VolunteerUpkeep } from "@/components/VolunteerUpkeep";
import { loadVolunteers } from "@/lib/directorResources";
import { useCachedResource } from "@/lib/useCachedResource";

/** Drawing all 3,000 names at once makes the page stick. */
const PAGE = 100;
/** "Dec 12, 2026", from the date Airtable stores. */
const longDay = (date: string | null) => { const d = new Date(`${(date ?? "").slice(0, 10)}T12:00:00Z`); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); };
const hours = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
export default function VolunteersPage() {
  const [error, setError] = useState(""), [query, setQuery] = useState(""), [selected, setSelected] = useState<string>(""), [shown, setShown] = useState(PAGE);
  const { data } = useCachedResource("volunteers", loadVolunteers, { background: true, onError: (e) => setError(e instanceof Error ? e.message : "Unable to load volunteer data.") });
  const [filter, setFilter] = useState("All");
  const members = useMemo(() => data?.members.filter(m => (filter === "All" || (filter === "Active" ? m.active : !m.active)) && `${m.name} ${m.role} ${m.country}`.toLowerCase().includes(query.toLowerCase())) ?? [], [data, query, filter]);
  const member = data?.members.find(m => m.id === selected) || null;
  return (
    <ReviewPage>
      <PageHeader title="Volunteers" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!data ? (error ? null : <TableSkeleton />) : <>
        <Figures items={[{ label: "Total members", value: data.metrics.totalVolunteers.toLocaleString("en-US") }, { label: `Active since ${longDay(data.cutoff)}`, value: data.metrics.activeVolunteers.toLocaleString("en-US") }, { label: "Approved hours", value: hours(data.metrics.approvedHours) }]} />
        <section className="grid gap-x-12 gap-y-8 lg:grid-cols-[1fr_1.25fr]">
          <div className={`min-w-0 ${member ? "max-lg:hidden" : ""}`}>
            <SegmentedControl options={["All", "Active", "Inactive"].map((value) => ({ value, label: value }))} value={filter} onValueChange={(value) => { setFilter(value); setShown(PAGE); }} />
            <div className="mt-4"><SearchInput aria-label="Search volunteers" placeholder="Search name, role, or country" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} /></div>
            {members.length ? <ul className="mt-4 divide-y divide-border border-y border-border lg:max-h-160 lg:overflow-auto">{members.slice(0, shown).map((m) => <li key={m.id}><button type="button" aria-pressed={selected === m.id} onClick={() => setSelected(m.id)} className={`w-full px-3 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${selected === m.id ? "bg-muted" : "hover:bg-muted"}`}><span className="block font-medium">{m.name}</span><span className="text-sm text-muted-foreground"><Facts items={[m.role, m.approvedHours ? `${hours(m.approvedHours)} approved hours` : "No approved hours", m.active && "Active"]} /></span></button></li>)}</ul> : <p className="mt-6 text-base text-muted-foreground">No volunteers match your search.</p>}
            {members.length > shown ? <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => setShown(shown + PAGE)}>Show more ({(members.length - shown).toLocaleString("en-US")} left)</Button> : null}
          </div>
          <div className={`min-w-0 ${member ? "" : "max-lg:hidden"}`}>{member ? <>
            <button type="button" className={`${textLink} mb-4 text-base lg:hidden`} onClick={() => setSelected("")}>Back to all volunteers</button>
            <SectionTitle>{member.name}</SectionTitle>
            <p className="mt-1 text-base text-muted-foreground"><Facts items={[member.role, member.country]} /></p>
            <Figures className="mt-5" items={[{ label: "Approved hours", value: hours(member.approvedHours) }, { label: "Awaiting approval", value: String(member.pending) }]} />
            <div className="mt-6">{member.hours.length ? <DataTable headers={["Activity", "Hours", "Status", { label: "Date", hideBelow: "sm" }]}>{member.hours.map((h) => <DataRow key={h.id}><DataCell>{h.activity}</DataCell><DataCell>{h.hours ?? ""}</DataCell><DataCell><StatusBadge status={h.status} /></DataCell><DataCell muted hideBelow="sm" className="whitespace-nowrap">{longDay(h.date)}</DataCell></DataRow>)}</DataTable> : <p className="text-base text-muted-foreground">This volunteer hasn&apos;t submitted any hours yet.</p>}</div>
            <VolunteerUpkeep key={member.id} personId={member.id} name={member.name} />
          </> : <p className="text-base text-muted-foreground">Select a volunteer to view their hours.</p>}</div>
        </section>
      </>}
    </ReviewPage>
  );
}
