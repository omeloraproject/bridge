import { Suspense } from "react";
import Link from "next/link";
import { after } from "next/server";
import { SectionTitle, textLink } from "@omelora/sunrise";
import { auth } from "@/auth";
import { Plan } from "@/components/clubs/Plan";
import { ProjectSummary } from "@/components/clubs/ProjectHealth";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { DirectorHome } from "@/components/dashboard/DirectorHome";
import { RecordGaps } from "@/components/dashboard/RecordGaps";
import { LeaderSummary } from "@/components/dashboard/SummaryCards";
import { MyWork } from "@/components/work/MyWork";
import { fetchPeopleDirectory } from "@/lib/airtable/people";
import { upNext, upNextTitle } from "@/lib/clubs/plan";
import { dollars } from "@/lib/clubs/domain";
import { outstanding, owedCents } from "@/lib/clubs/numbers";
import { staffTodo } from "@/lib/clubs/todo";
import { isActive, planFor, projectCards, sharedFundraisers } from "@/lib/clubs/project-health";
import { allClubs, read } from "@/lib/clubs/records";
import { pretendToday } from "@/lib/clubs/reminders";
import { currentDirector } from "@/lib/directorAuth";
import { getPendingReviewCounts } from "@/lib/pendingReview";
import { isLeaderRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

/** Directors' Home is drawn here, on the server, so it arrives filled in instead of asking for each part afterward. */
export default async function HomePage({ searchParams }: { searchParams: Promise<{ today?: string }> }) {
  const [session, { today }] = await Promise.all([auth(), searchParams]), user = session?.user;
  if (!isLeaderRole(user?.role)) return <Dashboard><Suspense fallback={null}><MyWork /></Suspense></Dashboard>;
  const clubs = process.env.CLUBS_ENABLED === "1";
  after(() => getOthersReady(clubs));
  const pending = drawPending(clubs && !!user?.staff, today ?? null), projects = clubs ? drawProjects(!!user?.staff, today ?? null) : null;
  // A placeholder stays up for about a third of a second once it's shown, so only show one when Airtable is slow to answer.
  const ready = await Promise.race([Promise.all([pending, projects]), new Promise<null>((done) => setTimeout(() => done(null), 200))]);
  return (
    <DirectorHome
      name={user?.firstName || "there"} hasVolunteerView={!!user?.hasVolunteerView}
      pending={<>{ready ? ready[0] : <Suspense fallback={<LeaderSummary loading pending={null} />}>{pending}</Suspense>}<Suspense fallback={null}><RecordGaps /></Suspense></>}
      projects={ready || !projects ? ready?.[1] : <Suspense fallback={<div role="status" aria-label="Loading your projects" className="grid animate-pulse gap-6 lg:grid-cols-3">{[1, 2, 3].map((n) => <div key={n} className="h-96 rounded-2xl bg-muted" />)}</div>}>{projects}</Suspense>}
    />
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

async function drawPending(staff: boolean, today: string | null) {
  const [pending, todo] = await Promise.all([
    getPendingReviewCounts(currentDirector()).catch((error) => { console.error("[dashboard] counts", error); return null; }),
    staff ? staffTodo(pretendToday(today)).catch((error) => { console.error("[dashboard] fundraising", error); return null; }) : null,
  ]);
  return pending ? <LeaderSummary loading={false} pending={pending} fundraising={todo?.count ?? null} /> : <p className="text-base text-muted-foreground">We couldn&apos;t load your review queue. Please refresh to try again.</p>;
}

/** The rest of Home still works if this can't load. `staff` only decides which links show. Those pages check for themselves. */
async function drawProjects(staff: boolean, today: string | null) {
  const day = pretendToday(today), [all, missing] = await Promise.all([projectCards(day).catch((error) => { console.error("[dashboard] projects", error); return null; }), staff ? outstanding().catch(() => []) : []]);
  if (!all) return <p className="text-base text-muted-foreground">We couldn&apos;t load your projects. Please refresh to try again.</p>;
  // The ones with clubs that still owe us an answer come first.
  const owed = (c: (typeof all)[number]) => Number(c.closing.some((x) => !x.settled)), cards = all.filter((c) => isActive(c.project)).sort((a, b) => owed(b) - owed(a) || b.rounds.length - a.rounds.length), next = staff ? upNext(planFor(all, day, await sharedFundraisers()), day) : [];
  return (
    <>
      <section aria-labelledby="open-projects" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1" id="open-projects"><SectionTitle>Open projects</SectionTitle>{staff ? <Link className={`${textLink} text-base`} href="/admin/clubs/projects">View all projects</Link> : null}</div>
        {cards.length ? <div className="grid items-start gap-6 lg:grid-cols-3">{cards.map((c) => <ProjectSummary key={c.project.id} card={c} links={staff} />)}</div> : <p className="text-base text-muted-foreground">There are no open projects at the moment.</p>}
        {missing.length ? <p className="text-base">Another {dollars(owedCents(missing))} has been reported, and we haven&apos;t confirmed that it arrived. <Link className={textLink} href="/admin/clubs/numbers#owed">View proceeds</Link></p> : null}
      </section>
      {next.length ? <section className="flex flex-col gap-2"><div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><SectionTitle>{upNextTitle(next)}</SectionTitle><Link className={`${textLink} text-base`} href="/admin/clubs?plan=all#plan">View the full plan</Link></div><Plan steps={next} /></section> : null}
    </>
  );
}
