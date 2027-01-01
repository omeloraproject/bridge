import Link from "next/link";
import { DashboardPage, DataCell, DataRow, DataTable, Figures, Row, Rows, SectionTitle, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { ResultsNav } from "@/components/clubs/ResultsNav";
import { TabTitle } from "@/components/clubs/TabTitle";
import { staffPage } from "@/lib/clubs/access";
import { dollars } from "@/lib/clubs/domain";
import { outstanding, owedCents, seasonNumbers } from "@/lib/clubs/numbers";
import { projectCards } from "@/lib/clubs/project-health";
import { FUNDRAISE_URL } from "@/lib/urls";
import { checkBank } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Results" };

export default async function NumbersPage() {
  const [, n, owed, cards] = await Promise.all([staffPage(), seasonNumbers(), outstanding(), projectCards()]);
  // The same totals as Home and the project cards, for every project with something to show.
  const projects = n.byProject.flatMap((p) => { const card = cards.find((c) => c.project.id === p.project.id); return card && (p.clubs || card.raisedCents) ? [{ ...p, card }] : []; });
  return (
    <DashboardPage width="lg">
      <TabTitle>Results</TabTitle>
      <ResultsNav here="money" />
      <section className="flex flex-col gap-6">
        <Figures large items={[{ label: "Collected online", value: dollars(n.money.collected) }, { label: "After fees and event costs", value: dollars(n.money.net) }, { label: "Deposited", value: dollars(n.money.settled) }, { label: "Pending deposit", value: dollars(n.money.pending) }]} />
        {n.projected || n.averagePerClub !== null || n.money.refunds ? <p className="text-base text-muted-foreground">{n.projected ? `Open and planned fundraisers have combined goals of ${dollars(n.projected)}, which is a target rather than a forecast.` : ""}{n.averagePerClub !== null ? ` Clubs that have raised anything average ${dollars(n.averagePerClub)}.` : ""}{n.money.refunds ? ` ${dollars(n.money.refunds)} has been refunded.` : ""}</p> : null}
        <ActionForm className="items-start" action={checkBank}><SubmitButton variant="secondary" pending="Checking…">Check for new payouts</SubmitButton></ActionForm>
      </section>
      <section className="flex flex-col gap-3"><SectionTitle>By project</SectionTitle>
        <DataTable headers={["Project", { label: "Clubs", hideBelow: "sm" }, "Raised", { label: "Reported, not received", hideBelow: "sm" }]}>{projects.map((p) => <DataRow key={p.project.id}><DataCell>{p.project.name}</DataCell><DataCell hideBelow="sm">{p.clubs}</DataCell><DataCell>{dollars(p.card.raisedCents)}</DataCell><DataCell hideBelow="sm">{p.card.reportedCents ? dollars(p.card.reportedCents) : "—"}</DataCell></DataRow>)}</DataTable>
        <p className="text-base text-muted-foreground">Raised includes donations and proceeds we&apos;ve received through any fundraiser, while the totals above cover only payments made through Bridge. Earlier records are available on <a className={textLink} href={`${FUNDRAISE_URL}/admin`}>our previous site&apos;s admin page</a>.</p></section>
      <section id="owed" className="flex scroll-mt-6 flex-col gap-3"><div><SectionTitle>Proceeds not yet received{owed.length ? `, ${dollars(owedCents(owed))}` : ""}</SectionTitle><p className="mt-1 text-base text-muted-foreground">The amount each club reported, less the donations we&apos;ve matched to it. Please verify before contacting them.</p></div>
        {owed.length ? <DataTable headers={["Club", { label: "Project", hideBelow: "md" }, "Reported", "Received", "Difference"]}>{owed.map((o) => <DataRow key={o.id}><DataCell>{o.teamId ? <Link className={textLink} href={`/admin/clubs/track?project=${o.projectId}&club=${o.teamId}#club-${o.teamId}`}>{o.club}</Link> : o.club}{o.submitted ? <span className="block text-muted-foreground">Reported as sent</span> : null}</DataCell><DataCell muted hideBelow="md">{o.project}</DataCell><DataCell>{dollars(o.reported)}</DataCell><DataCell>{dollars(o.received)}</DataCell><DataCell>{dollars(o.reported - o.received)}</DataCell></DataRow>)}</DataTable> : <p className="text-base">Nothing outstanding.</p>}</section>
      {n.rows.length ? <section className="flex flex-col gap-3"><SectionTitle>Program performance</SectionTitle><Rows>{n.rows.map(([label, value]) => <Row key={label} title={label} side={<strong className="font-semibold text-foreground">{value}</strong>} />)}</Rows></section> : null}
    </DashboardPage>
  );
}
