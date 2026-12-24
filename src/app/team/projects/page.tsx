import { DashboardHeader, DashboardPage, EmptyState, Row, Rows, SectionTitle } from "@omelora/sunrise";
import { shortDate } from "@/lib/clubs/domain";
import { allProjects, read, links, type Project } from "@/lib/clubs/records";
import { requirePermission } from "@/lib/team/guard";
import { SITE_URL } from "@/lib/urls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Projects" };

export default async function TeamProjects() {
  await requirePermission("projects", "/team/projects");
  const [projects, joined] = await Promise.all([allProjects(), read("Teams History")]);
  const clubs = (id: string) => new Set(joined.filter((r) => links(r.fields.Project).includes(id)).flatMap((r) => links(r.fields.Team))).size;
  const list = (title: string, some: Project[]) => some.length ? (
    <section className="flex flex-col gap-3"><SectionTitle>{title}</SectionTitle>
      <Rows>{some.map((p) => { const n = clubs(p.id); return <Row key={p.id} href={`${SITE_URL}/projects/${p.slug || p.id}`} title={p.name} text={[p.goal ? `Goal $${p.goal.toLocaleString("en-US")}` : "", p.end ? `Ends ${shortDate(p.end)}` : ""].filter(Boolean).join(". ") || p.summary.slice(0, 140)} side={n ? `${n} ${n === 1 ? "club" : "clubs"}` : ""} />; })}</Rows>
    </section>
  ) : null;
  const done = (p: Project) => p.status === "Completed";
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Projects" description="Each one opens its public page. Project details are edited in Airtable." />
      {projects.length ? <>{list("Open to clubs", projects.filter((p) => p.open))}{list("In progress", projects.filter((p) => !p.open && !done(p)))}{list("Finished", projects.filter(done))}</> : <EmptyState title="No projects yet" />}
    </DashboardPage>
  );
}
