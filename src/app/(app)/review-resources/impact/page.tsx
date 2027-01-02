import { DashboardHeader, DashboardPage, Input, SectionTitle, Select, Textarea } from "@omelora/sunrise";
import { BRAND } from "@omelora/sunrise/brand";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { CopyText } from "@/components/clubs/CopyText";
import { Facts } from "@/components/clubs/Facts";
import { ResourceNav } from "@/components/work/review/ResourceNav";
import { BASIS, impact, USAGE } from "@/lib/opportunities/distribution";
import { COUNTS, type CountKey } from "@/lib/opportunities/schema";
import { prisma } from "@/lib/prisma";
import { dropUsage, saveUsage } from "../actions";

export const dynamic = "force-dynamic";
const n = (x: number) => x.toLocaleString("en-US");

export default async function Impact() {
  const [all, works] = await Promise.all([impact(), prisma.work.findMany({ where: { status: "approved", workflow: { not: "service" } }, orderBy: { title: "asc" }, take: 500, select: { id: true, title: true } })]), made = (Object.keys(COUNTS) as CountKey[]).filter((k) => all.totals[k]);
  const line = (k: CountKey) => `${COUNTS[k]}: ${n(all.totals[k])}`, confirmed = all.usage.filter((u) => u.basis === "confirmed");
  return <DashboardPage width="lg">
    <DashboardHeader title="Impact" description="What volunteers have made and where it went. Only approved work is counted, and each resource counts once, even if it went to several places." />
    <ResourceNav here="impact" />
    <section className="flex flex-col gap-4"><SectionTitle>Made by volunteers</SectionTitle>
      {made.length ? <><dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3"><Stat label="Volunteers with approved work" value={all.volunteers} />{made.map((k) => <Stat key={k} label={COUNTS[k]} value={all.totals[k]} />)}</dl>
        <CopyText label="Totals you can share" text={[`${BRAND.name} volunteers`, `Volunteers with approved work: ${n(all.volunteers)}`, ...made.map(line), all.published ? `Resources published: ${n(all.published)}` : ""].filter(Boolean).join("\n")} /></> : <p className="text-base text-muted-foreground">Totals will appear once you&apos;ve approved some work.</p>}</section>

    <section className="flex flex-col gap-4"><SectionTitle>Where it went</SectionTitle>
      {all.places.length ? <><Facts items={[`${n(all.delivered)} sent somewhere`, `${n(all.published)} published`, `${n(all.accepted)} accepted`]} />
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Organizations"><table className="w-full min-w-[32rem] text-left text-base"><thead><tr className="border-b border-border text-sm text-muted-foreground"><th scope="col" className="py-2 pr-4 font-medium">Organization</th>{["Sent", "Published", "Accepted", "Fixed"].map((h) => <th key={h} scope="col" className="px-4 py-2 text-right font-medium">{h}</th>)}</tr></thead>
          <tbody>{all.places.map((p) => <tr key={p.name} className="border-b border-border"><th scope="row" className="py-3 pr-4 font-semibold">{p.name}</th>{[p.sent, p.published, p.accepted, p.resolved].map((v, i) => <td key={i} className="px-4 py-3 text-right tabular-nums">{n(v)}</td>)}</tr>)}</tbody></table></div></> : <p className="text-base text-muted-foreground">Nothing has been sent yet.</p>}</section>

    <section className="flex flex-col gap-4"><SectionTitle>Who used it</SectionTitle>
      <p className="max-w-prose text-base leading-relaxed text-muted-foreground">Add numbers only when a school or organization tells you about our resources. Their total audience isn&apos;t ours to count, and we never record anything about one student.</p>
      {(Object.keys(BASIS) as (keyof typeof BASIS)[]).map((b) => { const list = all.usage.filter((u) => u.basis === b); return list.length ? <div key={b}><h3 className="text-base font-semibold">{BASIS[b]}</h3><ul className="mt-1 flex flex-col divide-y divide-border border-y border-border text-base">{list.map((u) => <li key={u.id} className="flex flex-wrap items-start justify-between gap-3 py-3"><div className="min-w-0"><p><strong className="font-semibold">{n(u.count)}</strong> {USAGE[u.kind as keyof typeof USAGE]?.toLowerCase()}, {u.organization}</p><p className="break-words text-muted-foreground"><Facts items={[u.work?.title ?? "The whole library", u.from || u.to ? [u.from, u.to].filter(Boolean).join(" to ") : null, `Source: ${u.source}`, u.note]} /></p></div><ActionForm action={dropUsage.bind(null, u.id)} confirm="Remove this number?"><SubmitButton size="sm" variant="ghost" aria-label={`Remove ${n(u.count)} from ${u.organization}`}>Remove</SubmitButton></ActionForm></li>)}</ul></div> : null; })}
      {confirmed.length ? <p className="text-base text-muted-foreground">The same students can appear in more than one of these, so please don&apos;t add them together.</p> : null}
      <details className="rounded-2xl border border-border p-5"><summary className="cursor-pointer text-base font-semibold">Add a number</summary>
        <ActionForm className="mt-5 max-w-xl" action={saveUsage}><Input name="organization" label="School or organization" required maxLength={160} /><Select name="workId" label="What they used" defaultValue=""><option value="">The whole library</option>{works.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</Select>
          <Select name="kind" label="What was counted" defaultValue="students">{Object.entries(USAGE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select><Input name="count" type="number" inputMode="numeric" min={1} step={1} label="Number" required />
          <Select name="basis" label="How sure is this number?" defaultValue="confirmed">{Object.entries(BASIS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select><Input name="source" label="Where it came from" placeholder="Email from the head teacher, January 12" required maxLength={400} />
          <div className="grid gap-5 sm:grid-cols-2"><Input name="from" type="date" label="First day (optional)" /><Input name="to" type="date" label="Last day (optional)" /></div><Textarea id="usage-note" name="note" label="Note (optional)" rows={2} maxLength={1000} />
          <SubmitButton className="self-start">Add number</SubmitButton></ActionForm></details></section>
  </DashboardPage>;
}
const Stat = ({ label, value }: { label: string; value: number }) => <div className="flex flex-col-reverse"><dt className="text-base text-muted-foreground">{label}</dt><dd className="text-3xl font-semibold tabular-nums tracking-tight">{n(value)}</dd></div>;
