import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClasses, DashboardHeader, DashboardPage } from "@omelora/sunrise";
import { requireClub } from "@/lib/clubs/access";
import { available, type Audience, type Phones, type SchoolType } from "@/lib/clubs/catalog";
import { getProfile, isActivated } from "@/lib/clubs/fundraisers";
import { inDays, openDays } from "@/lib/clubs/commit";
import { longDate, projectFor } from "@/lib/clubs/domain";
import { joinable } from "@/lib/clubs/events";
import { openProjects, participationsOf, today } from "@/lib/clubs/records";
import { planOf } from "@/lib/clubs/registration";
import { prisma } from "@/lib/prisma";
import { IdeaPicker } from "./IdeaPicker";

export const dynamic = "force-dynamic";
export const metadata = { title: "Find a fundraiser" };

export default async function NewFundraiserPage({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Promise<{ project?: string }> }) {
  const [{ team }, query] = await Promise.all([params, searchParams]);
  const [me, profile, projects, settings, joined, [event]] = await Promise.all([requireClub(team), getProfile(team), openProjects(), prisma.clubCatalogSetting.findMany(), participationsOf(team), joinable(team)]);
  // Advisors read plans on the club's page. Picking one is for leaders.
  if (me.as === "advisor") redirect(`/clubs/${team}`);
  if (!isActivated(profile) && me.canEdit) redirect(`/clubs/${team}/setup`);
  const project = projectFor(projects, joined.map((j) => j.project.id), query.project);
  if (!project && projects.length) redirect(`/clubs/${team}/projects`);
  if (!project) return <DashboardPage><DashboardHeader title="Nothing is open right now" description="We'll email your club when the next project starts." /></DashboardPage>;
  const day = today(), days = openDays(project, day), plan = await planOf(team, project.id);
  // The day from sign-up is for their first one.
  const planned = plan?.date && inDays(plan.date, days) && !(await prisma.clubFundraiser.count({ where: { teamId: team } })) ? plan.date : "";
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Find your fundraiser" description={`For ${project.name}. Share a few details to see the best matches first. Every option uses online payments.`} />
      {event ? <section aria-label="Shared event" className="rounded-3xl bg-muted p-6 sm:p-9">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Join {event.title}</h2>
        <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{longDate(event.eventDate)} at {event.location}. We book the venue and create your ticket page, and your club brings its members, friends and family.</p>
        <Link className={`${buttonClasses({ size: "lg" })} mt-6`} href={`/clubs/${team}/events/${event.slug}`}>View the event</Link>
        <p className="mt-5 text-base text-muted-foreground">You can also plan your own fundraiser below.</p>
      </section> : null}
      <IdeaPicker team={team} project={project.id} canStart={me.canEdit} day={day} planned={planned} days={days} ideas={available(settings, project.id, (profile?.schoolType ?? "college") as SchoolType)}
        notes={Object.fromEntries(settings.filter((s) => s.note).map((s) => [s.key, s.note!]))}
        known={{ phones: (profile?.phones ?? null) as Phones | null, audience: (profile?.audienceSize ?? null) as Audience | null }} />
    </DashboardPage>
  );
}
