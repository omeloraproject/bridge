import { DashboardHeader, DashboardPage, Row, Rows, SectionTitle } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { requireClub } from "@/lib/clubs/access";
import { dollars, shortDate } from "@/lib/clubs/domain";
import { openProjects, participationsOf } from "@/lib/clubs/records";
import { SITE_URL } from "@/lib/urls";
import { join } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Projects" };

export default async function ProjectsPage({ params }: { params: Promise<{ team: string }> }) {
  const { team } = await params;
  const [me, open, past] = await Promise.all([requireClub(team), openProjects(), participationsOf(team)]);
  const joined = new Set(past.map((p) => p.project.id));
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Projects" description="Choose the project your club would like to support. You're already registered, so there's nothing else to complete." />
      {open.length ? open.map((p) => (
        <article key={p.id} className="grid items-center gap-7 md:grid-cols-2 md:gap-12">
          {p.imageUrl ? <img src={p.imageUrl} alt="" className="aspect-[4/3] w-full rounded-3xl bg-muted object-cover" /> : null}
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{p.name}</h2>
            <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{p.summary}</p>
            {p.goal ? <p className="mt-4 text-base">{dollars(p.goal * 100)} goal{p.end ? `, open until ${shortDate(p.end)}` : ""}</p> : null}
            <div className="mt-6 flex flex-wrap items-center gap-4">
              {joined.has(p.id) ? <p className="font-medium">Your club has joined this project.</p> : me.canEdit ? <ActionForm action={async () => { "use server"; return join(team, p.id); }}><SubmitButton size="lg" pending="Joining…">Join this project</SubmitButton></ActionForm> : null}
              {p.slug ? <a className="font-medium text-link underline underline-offset-4" href={`${SITE_URL}/projects/${p.slug}`}>View project details</a> : null}
            </div>
          </div>
        </article>
      )) : <p className="text-lg text-muted-foreground">No projects are open at the moment. We&apos;ll email you when the next one begins.</p>}
      {past.some((p) => !p.project.open) ? <section className="flex flex-col gap-3"><SectionTitle>Finished</SectionTitle><Rows>{past.filter((p) => !p.project.open).map((p) => <Row key={p.id} title={p.project.name} text={p.project.summary} side={p.reportedCents ? `${dollars(p.reportedCents)} reported` : undefined} />)}</Rows></section> : null}
    </DashboardPage>
  );
}
