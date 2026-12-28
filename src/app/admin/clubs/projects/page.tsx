import { DashboardHeader, DashboardPage, SectionTitle } from "@omelora/sunrise";
import { ProjectHealth } from "@/components/clubs/ProjectHealth";
import { staffPage } from "@/lib/clubs/access";
import { projectCards } from "@/lib/clubs/project-health";
import { pretendToday } from "@/lib/clubs/reminders";

export const dynamic = "force-dynamic";
export const metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ today?: string }> }) {
  const { today } = await searchParams, [, cards] = await Promise.all([staffPage(), projectCards(pretendToday(today ?? null))]), now = cards.filter((c) => c.project.status !== "Completed"), done = cards.filter((c) => c.project.status === "Completed");
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Projects" description="Green is on track, orange is slipping and red is behind. Raised is money people paid online." />
      <div className="grid items-start gap-6 lg:grid-cols-2">{now.map((c) => <ProjectHealth key={c.project.id} card={c} links />)}</div>
      {done.length ? <section className="flex flex-col gap-5"><SectionTitle>Finished projects</SectionTitle><div className="grid items-start gap-6 lg:grid-cols-2">{done.map((c) => <ProjectHealth key={c.project.id} card={c} heading="h3" />)}</div></section> : null}
    </DashboardPage>
  );
}
