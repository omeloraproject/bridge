import Link from "next/link";
import { DashboardHeader, DashboardPage, DataCell, DataRow, DataTable, Figures, Row, Rows, SectionTitle, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { requireStaff } from "@/lib/clubs/access";
import { dollars } from "@/lib/clubs/domain";
import { outstanding, seasonNumbers } from "@/lib/clubs/numbers";
import { checkBank } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Money and results" };

export default async function NumbersPage() {
  await requireStaff();
  const [n, owed] = await Promise.all([seasonNumbers(), outstanding()]);
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Money and results" description="Collected and in the bank are confirmed by Stripe and Givebutter. Goals and reported amounts are what clubs told us." />
      <section className="flex flex-col gap-6">
        <Figures large items={[{ label: "Collected online", value: dollars(n.money.collected) }, { label: "After fees and event costs", value: dollars(n.money.net) }, { label: "In the bank", value: dollars(n.money.settled) }, { label: "On its way to the bank", value: dollars(n.money.pending) }]} />
        <p className="text-base text-muted-foreground">Open and planned fundraisers have goals adding up to {dollars(n.projected)}. That&apos;s a hope, not a forecast.{n.averagePerClub !== null ? ` Clubs that have raised anything average ${dollars(n.averagePerClub)}.` : ""}{n.money.refunds ? ` ${dollars(n.money.refunds)} has been refunded.` : ""}</p>
        <ActionForm className="items-start" action={checkBank}><SubmitButton variant="secondary" pending="Checking…">Check for new payouts</SubmitButton></ActionForm>
      </section>
      <section className="flex flex-col gap-3"><SectionTitle>By project</SectionTitle>
        <DataTable headers={["Project", "Clubs", "Live", "Collected", { label: "In the bank", hideBelow: "sm" }]}>{n.byProject.map((p) => <DataRow key={p.project.id}><DataCell>{p.project.name}</DataCell><DataCell>{p.clubs}</DataCell><DataCell>{p.live}</DataCell><DataCell>{dollars(p.money.collected)}</DataCell><DataCell hideBelow="sm">{dollars(p.money.settled)}</DataCell></DataRow>)}</DataTable>
        <p className="text-base text-muted-foreground">Only fundraisers made here. Phase 1 totals are still in the <a className={textLink} href="https://fundraise.omelora.org/admin">Phase 1 admin</a>.</p></section>
      <section className="flex flex-col gap-3"><div><SectionTitle>Phase 1 money we&apos;re still waiting for</SectionTitle><p className="mt-1 text-base text-muted-foreground">What the club said it raised, minus the donations we can match to it. Check before you write to them.</p></div>
        {owed.length ? <DataTable headers={["Club", { label: "Project", hideBelow: "md" }, "Reported", "Received", "Difference"]}>{owed.map((o) => <DataRow key={o.id}><DataCell>{o.teamId ? <Link className={textLink} href={`/clubs/${o.teamId}`}>{o.club}</Link> : o.club}{o.submitted ? <span className="block text-muted-foreground">Says it was sent</span> : null}</DataCell><DataCell muted hideBelow="md">{o.project}</DataCell><DataCell>{dollars(o.reported)}</DataCell><DataCell>{dollars(o.received)}</DataCell><DataCell>{dollars(o.reported - o.received)}</DataCell></DataRow>)}</DataTable> : <p className="text-base">Nothing outstanding.</p>}</section>
      <section className="flex flex-col gap-3"><SectionTitle>How it&apos;s working</SectionTitle><Rows>{n.rows.map(([label, value]) => <Row key={label} title={label} side={<strong className="font-semibold text-foreground">{value}</strong>} />)}</Rows></section>
    </DashboardPage>
  );
}
