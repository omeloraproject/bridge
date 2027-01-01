import { DashboardPage, SectionTitle } from "@omelora/sunrise";
import { ProjectHealth } from "@/components/clubs/ProjectHealth";
import { ResultsNav } from "@/components/clubs/ResultsNav";
import { TabTitle } from "@/components/clubs/TabTitle";
import { staffPage } from "@/lib/clubs/access";
import { projectCards } from "@/lib/clubs/project-health";
import { pretendToday } from "@/lib/clubs/reminders";

export const dynamic = "force-dynamic";
export const metadata = { title: "Results" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ today?: string }> }) {
  const { today } = await searchParams, [, cards] = await Promise.all([staffPage(), projectCards(pretendToday(today ?? null))]), now = cards.filter((c) => c.project.status !== "Completed"), done = cards.filter((c) => c.project.status === "Completed");
  return (
    <DashboardPage width="lg">
      <TabTitle>Results</TabTitle>
      <ResultsNav here="projects" />
      <ul className="sr-rows">{now.map((c) => <li key={c.project.id}><ProjectHealth card={c} links /></li>)}</ul>
      {done.length ? <section className="flex flex-col gap-4"><SectionTitle>Finished projects</SectionTitle><ul className="sr-rows">{done.map((c) => <li key={c.project.id}><ProjectHealth card={c} /></li>)}</ul></section> : null}
    </DashboardPage>
  );
}
