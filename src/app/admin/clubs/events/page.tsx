import Link from "next/link";
import { buttonClasses, DashboardHeader, DashboardPage, Row, Rows, StatusBadge } from "@omelora/sunrise";
import { staffPage } from "@/lib/clubs/access";
import { dollars, longDate, moneyFor, ticketsSold } from "@/lib/clubs/domain";
import { EVENT_LABEL, isIn } from "@/lib/clubs/event-rules";
import { listEvents } from "@/lib/clubs/events";

export const dynamic = "force-dynamic";
export const metadata = { title: "Events" };

export default async function EventsPage() {
  const [, events] = await Promise.all([staffPage(), listEvents()]);
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Events" description="You book one place, and many clubs sell tickets to it. Each club has its own page and its own total." actions={<Link className={buttonClasses({})} href="/admin/clubs/events/new">New event</Link>} />
      {events.length ? <Rows>{events.map((e) => {
        const clubs = e.fundraisers.filter(isIn), payments = clubs.flatMap((f) => f.payments);
        return <Row key={e.id} link={Link} href={`/admin/clubs/events/${e.slug}`} title={e.title} text={`${longDate(e.eventDate)} · ${clubs.length} ${clubs.length === 1 ? "club" : "clubs"} · ${ticketsSold(payments)} tickets · ${dollars(moneyFor(payments).collected)}`} side={<StatusBadge status={EVENT_LABEL[e.status]} />} />;
      })}</Rows> : <p className="text-base text-muted-foreground">No events yet.</p>}
    </DashboardPage>
  );
}
