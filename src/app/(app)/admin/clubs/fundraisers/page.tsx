import Link from "next/link";
import { DashboardHeader, DashboardPage, StatusBadge } from "@omelora/sunrise";
import { Facts } from "@/components/clubs/Facts";
import { Filtered } from "@/components/clubs/Filtered";
import { staffPage } from "@/lib/clubs/access";
import { dollars, moneyFor, shortDate, STATUS_LABEL, STATUSES, type Status } from "@/lib/clubs/domain";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Solo fundraisers" };

/** Only the ones clubs plan themselves. A club's part of a shared event is on that event's page. */
export default async function FundraisersPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const [, all, { show = "" }] = await Promise.all([staffPage(), prisma.clubFundraiser.findMany({ where: { sharedEventId: null }, include: { payments: true }, orderBy: { updatedAt: "desc" } }), searchParams]);
  return (
    <DashboardPage width="lg">
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href="/admin/clubs/events">Fundraisers</Link></p>
      <DashboardHeader title="Solo fundraisers" />
      <Filtered label="Filter by status" start={show} choices={[{ key: "", label: "All" }, ...STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s] }))]} empty="No solo fundraisers yet. They'll appear here as soon as a club starts one."
        items={all.map((f) => ({ id: f.id, in: [f.status], row: <Link href={`/admin/clubs/fundraisers/${f.id}`} className="sr-row"><span className="sr-row-main"><span className="sr-row-title">{f.title}</span><span className="sr-row-text"><Facts items={[f.teamName, f.eventDate && shortDate(f.eventDate), `${dollars(moneyFor(f.payments).collected)} of ${dollars(f.goalCents)}`]} /></span></span><span className="sr-row-side"><StatusBadge status={STATUS_LABEL[f.status as Status]} /></span></Link> }))} />
    </DashboardPage>
  );
}
