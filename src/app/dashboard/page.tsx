import { Suspense } from "react";
import Link from "next/link";
import { after } from "next/server";
import { SectionTitle, textLink } from "@omelora/sunrise";
import { auth } from "@/auth";
import { KnownSession } from "@/components/KnownSession";
import { Plan } from "@/components/clubs/Plan";
import { ProjectSummary } from "@/components/clubs/ProjectHealth";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { DirectorHome } from "@/components/dashboard/DirectorHome";
import { RecordGaps } from "@/components/dashboard/RecordGaps";
import { LeaderSummary } from "@/components/dashboard/SummaryCards";
import { fetchPeopleDirectory } from "@/lib/airtable/people";
import { upNext } from "@/lib/clubs/plan";
import { isActive, planFor, projectCards } from "@/lib/clubs/project-health";
import { allClubs, read } from "@/lib/clubs/records";
import { pretendToday } from "@/lib/clubs/reminders";
import { currentDirector } from "@/lib/directorAuth";
import { getPendingReviewCounts } from "@/lib/pendingReview";
import { isLeaderRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

/** Directors' Home is drawn here, on the server, so it arrives filled in instead of asking for each part afterward. */
export default async function HomePage({ searchParams }: { searchParams: Promise<{ today?: string }> }) {
  const [session, { today }] = await Promise.all([auth(), searchParams]), user = session?.user;
  if (!isLeaderRole(user?.role)) return <KnownSession session={session}><Dashboard /></KnownSession>;
  const clubs = process.env.CLUBS_ENABLED === "1";
  after(() => getOthersReady(clubs));
  const pending = drawPending(), projects = clubs ? drawProjects(!!user?.staff, today ?? null) : null;
  // A placeholder stays up for about a third of a second once it's shown, so only show one when Airtable is slow to answer.
  const ready = await Promise.race([Promise.all([pending, projects]), new Promise<null>((done) => setTimeout(() => done(null), 200))]);
  return (
    <KnownSession session={session}>
      <DirectorHome
        name={user?.firstName || "there"} hasVolunteerView={!!user?.hasVolunteerView}
        pending={<>{ready ? ready[0] : <Suspense fallback={<LeaderSummary loading pending={null} />}>{pending}</Suspense>}<Suspense fallback={null}><RecordGaps /></Suspense></>}
        projects={ready || !projects ? ready?.[1] : <Suspense fallback={<div role="status" aria-label="Loading your projects" className="grid animate-pulse gap-6 lg:grid-cols-3">{[1, 2, 3].map((n) => <div key={n} className="h-96 rounded-2xl bg-muted" />)}</div>}>{projects}</Suspense>}
      />
    </KnownSession>
  );
}

/** Load what the other director pages need once Home has been sent, one at a time so Airtable isn't rushed. */
let lastReady = 0;
async function getOthersReady(clubs: boolean) {
  if (Date.now() - lastReady < 60_000) return;
  lastReady = Date.now();
  try {
    if (clubs) { await allClubs(); await read("Recruitments"); await read("Liaisons History"); await read("Liaisons"); }
    await fetchPeopleDirectory();
  } catch (error) { console.error("[dashboard] getting other pages ready", error); }
}

async function drawPending() {
  const pending = await getPendingReviewCounts(currentDirector()).catch((error) => { console.error("[dashboard] counts", error); return null; });
  return pending ? <LeaderSummary loading={false} pending={pending} /> : <p className="text-base text-muted-foreground">We couldn&apos;t load what&apos;s waiting for you. Refresh to try again.</p>;
}

/** The rest of Home still works if this can't load. `staff` only decides which links show. Those pages check for themselves. */
async function drawProjects(staff: boolean, today: string | null) {
  const day = pretendToday(today), all = await projectCards(day).catch((error) => { console.error("[dashboard] projects", error); return null; });
  if (!all) return <p className="text-base text-muted-foreground">We couldn&apos;t load your projects. Refresh to try again.</p>;
  // The ones closing out come first, since clubs there owe us an answer.
  const cards = all.filter((c) => isActive(c.project)).sort((a, b) => Number(a.project.open) - Number(b.project.open)), next = staff ? upNext(planFor(all, day)) : [];
  return (
    <>
      <section aria-labelledby="open-projects" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1" id="open-projects"><SectionTitle>Open projects</SectionTitle>{staff ? <Link className={`${textLink} text-base`} href="/admin/clubs/projects">See every project</Link> : null}</div>
        {cards.length ? <div className="grid items-start gap-6 lg:grid-cols-3">{cards.map((c) => <ProjectSummary key={c.project.id} card={c} links={staff} />)}</div> : <p className="text-base text-muted-foreground">No open projects right now.</p>}
      </section>
      {next.length ? <section className="flex flex-col gap-2"><div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><SectionTitle>{next[0].state === "next" ? "Coming up" : "This week"}</SectionTitle><Link className={`${textLink} text-base`} href="/admin/clubs#plan">See the whole plan</Link></div><Plan steps={next} /></section> : null}
    </>
  );
}
