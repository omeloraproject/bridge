import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardHeader, DashboardPage } from "@omelora/sunrise";
import { staffPage } from "@/lib/clubs/access";
import { GuestList } from "@/components/clubs/GuestList";
import { findEvent } from "@/lib/clubs/events";
import { guestLists } from "@/lib/clubs/guests";
import { guest } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Guest list" };

export default async function DoorPage({ params }: { params: Promise<{ event: string }> }) {
  const [, e] = await Promise.all([staffPage(), params.then((p) => findEvent(p.event))]);
  if (!e) notFound();
  return (
    <DashboardPage>
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={`/admin/clubs/events/${e.slug}`}>{e.title}</Link></p>
      <DashboardHeader title="Guest list" description="Everyone attending, across all clubs. Clubs can also check in their own guests." />
      <GuestList lists={await guestLists({ sharedEventId: e.id })} act={guest.bind(null, e.id)} venueForm={!!e.waiverUrl} everyClub canEdit />
    </DashboardPage>
  );
}
