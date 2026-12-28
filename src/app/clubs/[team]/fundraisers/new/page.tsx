import { redirect } from "next/navigation";
import { DashboardHeader, DashboardPage } from "@omelora/sunrise";
import { requireClub } from "@/lib/clubs/access";
import { available, type Audience, type Phones, type SchoolType } from "@/lib/clubs/catalog";
import { getProfile, isActivated } from "@/lib/clubs/fundraisers";
import { inDays, openDays } from "@/lib/clubs/commit";
import { openProjects, today } from "@/lib/clubs/records";
import { planOf } from "@/lib/clubs/registration";
import { prisma } from "@/lib/prisma";
import { IdeaPicker } from "./IdeaPicker";

export const dynamic = "force-dynamic";
export const metadata = { title: "Find a fundraiser" };

export default async function NewFundraiserPage({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Promise<{ project?: string }> }) {
  const [{ team }, query] = await Promise.all([params, searchParams]);
  const [me, profile, projects, settings] = await Promise.all([requireClub(team), getProfile(team), openProjects(), prisma.clubCatalogSetting.findMany()]);
  // Advisors read plans on the club's page. Picking one is for leaders.
  if (me.as === "advisor") redirect(`/clubs/${team}`);
  if (!isActivated(profile) && me.canEdit) redirect(`/clubs/${team}/setup`);
  const project = projects.find((p) => p.id === query.project) ?? projects[0];
  if (!project) return <DashboardPage><DashboardHeader title="Nothing is open right now" description="We'll email your club when the next project starts." /></DashboardPage>;
  const day = today(), days = openDays(project, day), plan = await planOf(team, project.id);
  // The day from sign-up is for their first one.
  const planned = plan?.date && inDays(plan.date, days) && !(await prisma.clubFundraiser.count({ where: { teamId: team } })) ? plan.date : "";
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Find your fundraiser" description={"Answer what you can and the best fits move to the top. Every one of these takes payment online."} />
      <IdeaPicker team={team} project={project.id} canStart={me.canEdit} day={day} planned={planned} days={days} ideas={available(settings, project.id, (profile?.schoolType ?? "college") as SchoolType)}
        notes={Object.fromEntries(settings.filter((s) => s.note).map((s) => [s.key, s.note!]))}
        known={{ phones: (profile?.phones ?? null) as Phones | null, audience: (profile?.audienceSize ?? null) as Audience | null }} />
    </DashboardPage>
  );
}
