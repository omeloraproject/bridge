import { Facts } from "@/components/clubs/Facts";
import Link from "next/link";
import { buttonClasses, DashboardPage, Row, Rows, SectionTitle, StatusBadge } from "@omelora/sunrise";
import { TabTitle } from "@/components/clubs/TabTitle";
import { staffPage } from "@/lib/clubs/access";
import { dollars, longDate, moneyFor, ticketsSold } from "@/lib/clubs/domain";
import { EVENT_LABEL, isIn } from "@/lib/clubs/event-rules";
import { listEvents } from "@/lib/clubs/events";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fundraisers" };

export default async function EventsPage() {
  const [, events, solo] = await Promise.all([staffPage(), listEvents(), prisma.clubFundraiser.count({ where: { sharedEventId: null, status: { not: "cancelled" } } })]);
  return (
    <DashboardPage width="lg">
      <TabTitle>Fundraisers</TabTitle>
      <div className="-mb-4"><Link className={buttonClasses({})} href="/admin/clubs/events/new">New fundraiser</Link></div>
      {events.length ? <Rows>{events.map((e) => {
        const clubs = e.fundraisers.filter(isIn), payments = clubs.flatMap((f) => f.payments);
        return <Row key={e.id} link={Link} href={`/admin/clubs/events/${e.slug}`} title={e.title} text={<Facts items={[longDate(e.eventDate), `${clubs.length} Team ${clubs.length === 1 ? "Fundraiser" : "Fundraisers"}`, `${ticketsSold(payments)} tickets`, `${dollars(moneyFor(payments).collected)} online`]} />} side={<StatusBadge status={EVENT_LABEL[e.status]} />} />;
      })}</Rows> : <p className="text-base text-muted-foreground">No fundraisers yet.</p>}
      <section className="flex flex-col gap-3"><SectionTitle>Solo fundraisers</SectionTitle>
        <Rows><Row link={Link} href="/admin/clubs/fundraisers" title="Fundraisers clubs plan themselves" text="For clubs that would rather host their own than join one of ours." side={String(solo)} />
          <Row link={Link} href="/admin/clubs/catalog" title="Fundraiser ideas" text="Choose which ideas those clubs can pick." /></Rows></section>
    </DashboardPage>
  );
}
