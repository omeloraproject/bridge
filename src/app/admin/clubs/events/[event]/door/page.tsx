import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardHeader, DashboardPage } from "@omelora/sunrise";
import { staffPage } from "@/lib/clubs/access";
import { doorList, findEvent } from "@/lib/clubs/events";
import { arrive } from "../../actions";
import { DoorList } from "./DoorList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Door list" };

export default async function DoorPage({ params }: { params: Promise<{ event: string }> }) {
  const [, e] = await Promise.all([staffPage(), params.then((p) => findEvent(p.event))]);
  if (!e) notFound();
  return (
    <DashboardPage>
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={`/admin/clubs/events/${e.slug}`}>{e.title}</Link></p>
      <DashboardHeader title="Door list" description="Everyone with a ticket, from every club. Clubs can check in their own people too." />
      <DoorList guests={await doorList(e.id)} arrive={arrive.bind(null, e.id)} />
    </DashboardPage>
  );
}
