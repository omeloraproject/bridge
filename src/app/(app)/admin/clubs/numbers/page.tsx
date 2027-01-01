import Link from "next/link";
import { DashboardPage, DataCell, DataRow, DataTable, Figures, Row, Rows, SectionTitle, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { ResultsNav } from "@/components/clubs/ResultsNav";
import { TabTitle } from "@/components/clubs/TabTitle";
import { staffPage } from "@/lib/clubs/access";
import { dollars } from "@/lib/clubs/domain";
import { outstanding, owedCents, seasonNumbers } from "@/lib/clubs/numbers";
import { projectCards } from "@/lib/clubs/project-health";
import { keptText } from "@/lib/clubs/project-money";
import { FUNDRAISE_URL } from "@/lib/urls";
import { checkBank } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Results" };

const sum = (lines: { cents: number }[]) => lines.reduce((n, l) => n + l.cents, 0);

export default async function NumbersPage() {
  const [, n, owed, cards] = await Promise.all([staffPage(), seasonNumbers(), outstanding(), projectCards()]);
  // The same totals as Home and the project cards, for every project with something to show.
  const projects = n.byProject.flatMap((p) => { const card = cards.find((c) => c.project.id === p.project.id); return card && (p.clubs || card.raisedCents || card.reportedCents) ? [{ ...p, card }] : []; });
  const all = cards.reduce((t, c) => ({ raised: t.raised + c.raisedCents, kept: t.kept + c.netCents, reported: t.reported + c.reportedCents, uncosted: t.uncosted + c.uncosted.cents, unknown: t.unknown + c.reportedUncostedCents }), { raised: n.shared.raised, kept: n.shared.kept, reported: n.shared.reported, uncosted: sum(n.shared.uncosted), unknown: sum(n.shared.reportedUncosted) });
  // Nothing is left to show after costs when nobody has said what they were.
  const after = (kept: number, unknown: number) => <>{keptText(kept, unknown, dollars)}{kept && unknown ? <span className="block text-muted-foreground">{dollars(unknown)} still needs its costs</span> : null}</>;
  const list = (names: string[]) => new Intl.ListFormat("en-US").format(names.length > 5 ? [...names.slice(0, 5), `${names.length - 5} more`] : names);
  return (
    <DashboardPage width="lg">
      <TabTitle>Results</TabTitle>
      <ResultsNav here="money" />
      <section className="flex flex-col gap-6">
        <Figures large items={[{ label: "Raised", value: dollars(all.raised) }, { label: "After fees and costs", value: keptText(all.kept, all.uncosted + all.unknown, dollars) }, { label: "Reported, not received", value: dollars(all.reported) }]} />
        <p className="text-base text-muted-foreground">This covers every project, including donations, cash and fundraisers entered in Airtable.{all.uncosted ? ` ${dollars(all.uncosted)} of it isn't included after costs, because Money Spent is blank on Airtable.` : ""}{all.unknown ? ` ${dollars(all.unknown)} of what's been reported is also missing its costs there.` : ""}{n.untotaled.length ? ` ${list(n.untotaled)} ${n.untotaled.length === 1 ? "is" : "are"} marked as completed on Airtable without a total, so nothing is counted for ${n.untotaled.length === 1 ? "it" : "them"} yet.` : ""}</p>
      </section>
      <section className="flex flex-col gap-6"><SectionTitle>Paid through Bridge</SectionTitle>
        <Figures items={[{ label: "Collected online", value: dollars(n.money.collected) }, { label: "After fees and event costs", value: dollars(n.money.net) }, { label: "Deposited", value: dollars(n.money.settled) }, { label: "Pending deposit", value: dollars(n.money.pending) }]} />
        {n.projected || n.averagePerClub !== null || n.money.refunds ? <p className="text-base text-muted-foreground">{n.projected ? `Open and planned fundraisers have combined goals of ${dollars(n.projected)}, which is a target rather than a forecast.` : ""}{n.averagePerClub !== null ? ` Clubs that have raised anything average ${dollars(n.averagePerClub)}.` : ""}{n.money.refunds ? ` ${dollars(n.money.refunds)} has been refunded.` : ""}</p> : null}
        <ActionForm className="items-start" action={checkBank}><SubmitButton variant="secondary" pending="Checking…">Check for new payouts</SubmitButton></ActionForm>
      </section>
      <section className="flex flex-col gap-3"><SectionTitle>By project</SectionTitle>
        <DataTable headers={["Project", { label: "Clubs", hideBelow: "sm" }, "Raised", { label: "After fees and costs", hideBelow: "md" }, { label: "Reported, not received", hideBelow: "sm" }]}>{projects.map((p) => <DataRow key={p.project.id}><DataCell>{p.project.name}</DataCell><DataCell hideBelow="sm">{p.clubs}</DataCell><DataCell>{dollars(p.card.raisedCents)}</DataCell><DataCell hideBelow="md">{after(p.card.netCents, p.card.uncosted.cents + p.card.reportedUncostedCents)}</DataCell><DataCell hideBelow="sm">{p.card.reportedCents ? dollars(p.card.reportedCents) : "—"}</DataCell></DataRow>)}{n.shared.raised || n.shared.kept || n.shared.reported ? <DataRow><DataCell>Not credited to one project</DataCell><DataCell hideBelow="sm">—</DataCell><DataCell>{dollars(n.shared.raised)}</DataCell><DataCell hideBelow="md">{after(n.shared.kept, sum(n.shared.uncosted) + sum(n.shared.reportedUncosted))}</DataCell><DataCell hideBelow="sm">{n.shared.reported ? dollars(n.shared.reported) : "—"}</DataCell></DataRow> : null}</DataTable>
        <p className="text-base text-muted-foreground">Raised counts money we&apos;ve received. An amount entered in Airtable moves there from Reported once its Money Status is Received. Earlier records are available on <a className={textLink} href={`${FUNDRAISE_URL}/admin`}>our previous site&apos;s admin page</a>.</p>
        <p className="text-base text-muted-foreground">Airtable&apos;s project totals cover fundraisers only, so donations made outside of one are added here.{n.onlyHere.length ? ` These totals also include ${list(n.onlyHere.map((x) => `${dollars(x.cents)} for ${x.name}`))} that clubs reported or raised on their earlier pages, which isn't in Airtable's totals. To add it there, enter it in Money Collected on the club's Team Fundraisers record.` : ""}</p></section>
      <section id="owed" className="flex scroll-mt-6 flex-col gap-3"><div><SectionTitle>Proceeds not yet received{owed.length ? `, ${dollars(owedCents(owed))}` : ""}</SectionTitle><p className="mt-1 text-base text-muted-foreground">What was reported, less the donations we&apos;ve matched to it. Please verify before contacting a club. For a fundraiser entered in Airtable, set its Money Status to Received once the money arrives.</p></div>
        {owed.length ? <DataTable headers={["From", { label: "Project", hideBelow: "md" }, "Reported", "Received", "Difference"]}>{owed.map((o) => <DataRow key={o.id}><DataCell>{o.teamId ? <Link className={textLink} href={`/admin/clubs/track?project=${o.projectId}&club=${o.teamId}#club-${o.teamId}`}>{o.club}</Link> : o.club}{o.submitted ? <span className="block text-muted-foreground">Reported as sent</span> : null}</DataCell><DataCell muted hideBelow="md">{o.project}</DataCell><DataCell>{dollars(o.reported)}</DataCell><DataCell>{dollars(o.received)}</DataCell><DataCell>{dollars(o.reported - o.received)}</DataCell></DataRow>)}</DataTable> : <p className="text-base">Nothing outstanding.</p>}</section>
      {n.rows.length ? <section className="flex flex-col gap-3"><SectionTitle>Program performance</SectionTitle><Rows>{n.rows.map(([label, value]) => <Row key={label} title={label} side={<strong className="font-semibold text-foreground">{value}</strong>} />)}</Rows></section> : null}
    </DashboardPage>
  );
}
