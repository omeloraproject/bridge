import { DashboardHeader, DashboardPage, Input, Select } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { Back } from "@/components/work/Back";
import { DESTINATIONS, idsIn, openBatches, placeName } from "@/lib/opportunities/distribution";
import { prisma } from "@/lib/prisma";
import { makeBatch } from "../../actions";

export const dynamic = "force-dynamic";

export default async function NewBatch({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const list = idsIn([(await searchParams).ids ?? []].flat()), [works, open] = await Promise.all([prisma.work.findMany({ where: { id: { in: list }, version: { gt: 0 } }, select: { id: true, title: true } }), openBatches()]);
  const month = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "America/New_York" }), save = makeBatch.bind(null, works.map((w) => w.id));
  return <DashboardPage width="sm">
    <Back href="/review-resources/batches">Batches</Back>
    <DashboardHeader title={works.length ? "Add to a batch" : "New batch"} description={works.length ? `${works.length} ${works.length === 1 ? "resource" : "resources"} selected. We'll check each one on the next page.` : "You can add resources to it afterward, from Review."} />
    {works.length ? <ul className="list-disc pl-5 text-base">{works.slice(0, 12).map((w) => <li key={w.id} className="break-words">{w.title}</li>)}{works.length > 12 ? <li>And {works.length - 12} more</li> : null}</ul> : null}
    {works.length && open.length ? <ActionForm action={save}><h2 className="text-lg font-semibold">Use a batch you&apos;ve started</h2><Select name="into" label="Batch" defaultValue={open[0].id}>{open.map((b) => <option key={b.id} value={b.id}>{b.name}, for {placeName(b.destination)}</option>)}</Select><SubmitButton className="self-start" pending="Adding…">Add to this batch</SubmitButton></ActionForm> : null}
    <ActionForm action={save}>{works.length && open.length ? <h2 className="text-lg font-semibold">Or start a new one</h2> : null}<input type="hidden" name="into" value="new" />
      <Input name="name" label="Name" required maxLength={120} defaultValue={`${month} batch`} /><Select name="destination" label="Where is it going?" defaultValue={DESTINATIONS[0]}>{DESTINATIONS.map((d) => <option key={d} value={d}>{placeName(d)}</option>)}</Select>
      <SubmitButton className="self-start" variant={works.length && open.length ? "outline" : "primary"} pending="Starting…">Start batch</SubmitButton></ActionForm>
  </DashboardPage>;
}
