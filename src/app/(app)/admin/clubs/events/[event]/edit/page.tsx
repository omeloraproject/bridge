import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DashboardHeader, DashboardPage, Notice } from "@omelora/sunrise";
import { staffPage } from "@/lib/clubs/access";
import { findEvent } from "@/lib/clubs/events";
import { costOpen } from "@/lib/clubs/event-rules";
import { allProjects, today } from "@/lib/clubs/records";
import { prisma } from "@/lib/prisma";
import { save } from "../../actions";
import { EventForm } from "../../EventForm";
import { valuesOf } from "../../values";

export const dynamic = "force-dynamic";
export const metadata = { title: "Change the event" };

export default async function EditEventPage({ params }: { params: Promise<{ event: string }> }) {
  const [, e, all] = await Promise.all([staffPage(), params.then((p) => findEvent(p.event)), allProjects()]);
  if (!e) notFound();
  if (!["draft", "open"].includes(e.status) || costOpen(e, today())) redirect(`/admin/clubs/events/${e.slug}`);
  const locked = !!(await prisma.clubFundraiser.count({ where: { sharedEventId: e.id, status: { in: ["approved", "published"] } } }));
  return (
    <DashboardPage>
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={`/admin/clubs/events/${e.slug}`}>{e.title}</Link></p>
      <DashboardHeader title="Change the event" />
      {locked ? <Notice>Because clubs have joined, the name, description, date, price and ticket numbers are locked. If you change the time or location, we&apos;ll email every club and advisor, but you&apos;ll need to notify ticket holders yourself.</Notice> : null}
      <EventForm action={save.bind(null, e.id)} values={valuesOf(e)} projects={all.filter((p) => p.open || e.projectIds.includes(p.id))} locked={locked} />
    </DashboardPage>
  );
}
