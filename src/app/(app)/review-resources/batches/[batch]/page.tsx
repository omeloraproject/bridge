import Link from "next/link";
import { notFound } from "next/navigation";
import { Checkbox, DashboardHeader, DashboardPage, Input, Notice, SectionTitle, Select, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { Facts } from "@/components/clubs/Facts";
import { Back } from "@/components/work/Back";
import { DownloadBatch } from "@/components/work/review/DownloadBatch";
import { KOLIBRI } from "@/lib/opportunities/batch";
import { checkedBatch, placeName, stepsFor } from "@/lib/opportunities/distribution";
import { COLLECTIONS, day } from "@/lib/opportunities/status";
import { dropBatch, dropItem, saveItemCollection, saveStep } from "../../actions";

export const dynamic = "force-dynamic";

export default async function BatchPage({ params }: { params: Promise<{ batch: string }> }) {
  const found = await checkedBatch((await params).batch);
  if (!found) notFound();
  const { batch, items, ready } = found, steps = stepsFor(batch.destination), sent = !!batch.uploadedAt, kolibri = batch.destination === KOLIBRI, next = steps.find(([k]) => !batch[k]), fix = items.filter((i) => i.checks.some((c) => c.level === "stop")).length;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  return <DashboardPage width="md">
    <Back href="/review-resources/batches">Batches</Back>
    <DashboardHeader title={batch.name} description={<Facts items={[placeName(batch.destination), `${items.length} ${items.length === 1 ? "resource" : "resources"}`, `Made by ${batch.createdBy} on ${day(batch.createdAt)}`]} />} />

    <section className="flex flex-col gap-4"><SectionTitle>What&apos;s in it</SectionTitle>
      {!items.length ? <p className="text-base text-muted-foreground">This batch is empty. Select approved work in <Link className={textLink} href="/review-resources?sent=ready">Review</Link>, then choose Add to a batch.</p>
        : sent ? null : fix ? <Notice tone="warning">{fix} of {items.length} {fix === 1 ? "needs" : "need"} fixing before you can download this batch.</Notice> : <Notice tone="success">Everything passed our checks.</Notice>}
      {items.length ? <ul className="flex flex-col divide-y divide-border border-y border-border">{items.map(({ item, checks }) => <li key={item.workId} className="flex flex-col gap-3 py-4 text-base">
        <div><Link className="break-words font-semibold hover:underline" href={`/review-resources/${item.workId}`}>{item.work.title}</Link><p className="text-muted-foreground"><Facts items={[item.work.credit ? `By ${item.work.credit}` : null, `Version ${item.version}`, item.collection]} /></p></div>
        {checks.length && !sent ? <ul className="flex flex-col gap-1">{checks.map((c) => <li key={c.message} className={c.level === "stop" ? "text-destructive" : "text-muted-foreground"}>{c.level === "stop" ? "Fix: " : "Check: "}{c.message}</li>)}</ul> : null}
        {sent ? null : <div className="flex flex-wrap items-end gap-3">
          {kolibri ? <ActionForm className="flex-row flex-wrap items-end gap-3" action={saveItemCollection.bind(null, batch.id, item.workId)}><Select id={`collection-${item.workId}`} key={item.collection} name="collection" label="Collection" defaultValue={item.collection ?? ""}><option value="" disabled>Choose one</option>{COLLECTIONS.map((c) => <option key={c}>{c}</option>)}</Select><SubmitButton size="sm" variant="outline">Save</SubmitButton></ActionForm> : null}
          <ActionForm action={dropItem.bind(null, batch.id, item.workId)}><SubmitButton size="sm" variant="ghost" aria-label={`Remove ${item.work.title} from this batch`}>Remove</SubmitButton></ActionForm></div>}
      </li>)}</ul> : null}
    </section>

    {ready ? <section className="flex flex-col gap-4"><SectionTitle>Download</SectionTitle>
      <p className="text-base leading-relaxed text-muted-foreground">You&apos;ll get the student files, the teacher files in their own folder, a spreadsheet of details, credits and a checklist. {kolibri ? "You'll upload them to Kolibri Studio yourself, because Bridge isn't connected to it." : "You'll send them yourself."}</p>
      <DownloadBatch id={batch.id} again={!!batch.exportedAt} />{batch.exportedAt ? <p className="text-base text-muted-foreground">Last downloaded {day(batch.exportedAt)}.</p> : null}</section> : null}

    {batch.exportedAt || sent ? <section className="flex flex-col gap-4"><SectionTitle>Where it stands</SectionTitle>
      <ol className="flex flex-col divide-y divide-border border-y border-border text-base">{steps.map(([k, label]) => <li key={k} className="flex flex-wrap justify-between gap-x-6 py-3"><span className={batch[k] ? "font-semibold" : "text-muted-foreground"}>{label}</span><span className="text-muted-foreground">{batch[k] ? day(batch[k]) : "Not yet"}</span></li>)}</ol>
      {batch.channelUrl ? <a className={`${textLink} break-all text-base`} href={batch.channelUrl} target="_blank" rel="noopener noreferrer">{batch.channelUrl}</a> : null}
      <ActionForm key={next?.[0] ?? "done"} action={saveStep.bind(null, batch.id)}><p className="text-base text-muted-foreground">Record each step after it really happens. Volunteers see when their work is published.</p>
        <Select name="step" label="What happened" defaultValue={next?.[0] ?? steps.at(-1)![0]}>{steps.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select><Input name="on" type="date" label="Date" defaultValue={today} max={today} required /><Input name="url" type="url" label="Public link (optional)" placeholder="https://" defaultValue={batch.channelUrl ?? ""} />
        <Checkbox name="email">If it&apos;s published, email each volunteer</Checkbox>
        <SubmitButton variant="outline" className="self-start">Save</SubmitButton></ActionForm></section> : null}
    {sent ? null : <ActionForm action={dropBatch.bind(null, batch.id)} confirm={`Delete "${batch.name}"? The resources in it stay as they are.`}><SubmitButton size="sm" variant="ghost" className="self-start" pending="Deleting…">Delete this batch</SubmitButton></ActionForm>}
  </DashboardPage>;
}
