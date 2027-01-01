import { Badge, DashboardHeader, DashboardPage, Input, SectionTitle, Select, Textarea } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { Facts } from "@/components/clubs/Facts";
import { ResourceNav } from "@/components/work/review/ResourceNav";
import { allTopics, roleTitle, topicRoles } from "@/lib/opportunities/distribution";
import { openTopic, resizeTopic, saveTopic } from "../actions";

export const dynamic = "force-dynamic";

export default async function Topics() {
  const all = await allTopics();
  return <DashboardPage width="md">
    <DashboardHeader title="Assignments" description="Ideas volunteers can pick when they don't have their own. Each one closes by itself once enough people have taken it." />
    <ResourceNav here="topics" />
    <details className="rounded-2xl border border-border p-5" open={!all.length}><summary className="cursor-pointer text-base font-semibold">Add an assignment</summary>
      <ActionForm className="mt-5" action={saveTopic}><Select name="role" label="Role">{topicRoles.map((o) => <option key={o.activityId} value={o.activityId}>{o.title}</option>)}</Select><Input name="title" label="Title" required maxLength={160} placeholder="Adding fractions with different denominators" /><Textarea id="topic-detail" name="detail" label="Short description" rows={2} maxLength={600} /><Input name="capacity" type="number" min={1} max={50} step={1} label="How many people can take it" defaultValue={1} required /><SubmitButton className="self-start">Add assignment</SubmitButton></ActionForm></details>
    {[...new Set(all.map((t) => t.activityId))].map((a) => <section key={a} className="flex flex-col gap-3"><SectionTitle>{roleTitle(a)}</SectionTitle>
      <ul className="flex flex-col divide-y divide-border border-y border-border">{all.filter((t) => t.activityId === a).map((t) => { const done = t.works.filter((w) => w.status === "approved").length, going = t.works.length - done; return <li key={t.id} className="flex flex-col gap-3 py-4 text-base">
        <div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="break-words font-semibold">{t.title}</p><p className="text-muted-foreground">{t.detail}</p><p className="text-muted-foreground"><Facts items={[t.code, `For ${t.capacity} ${t.capacity === 1 ? "person" : "people"}`, going ? `${going} in progress` : null, done ? `${done} approved` : null]} /></p></div><Badge variant={t.open ? "default" : "outline"}>{t.open ? "Open" : "Closed"}</Badge></div>
        <div className="flex flex-wrap items-end gap-3"><ActionForm className="flex-row items-end gap-3" action={resizeTopic.bind(null, t.id)}><Input id={`people-${t.id}`} key={t.capacity} name="capacity" type="number" min={1} max={50} step={1} label="People" aria-label={`People who can take ${t.title}`} defaultValue={t.capacity} className="w-24" /><SubmitButton size="sm" variant="outline">Save</SubmitButton></ActionForm><ActionForm action={openTopic.bind(null, t.id, !t.open)}><SubmitButton size="sm" variant="ghost" aria-label={`${t.open ? "Close" : "Open"} ${t.title}`}>{t.open ? "Close" : "Open again"}</SubmitButton></ActionForm></div>
      </li>; })}</ul></section>)}
  </DashboardPage>;
}
