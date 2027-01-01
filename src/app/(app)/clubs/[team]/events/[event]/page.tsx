import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Choice, ChoiceGroup, DashboardHeader, DashboardPage, Figures, Notice, Row, Rows, SectionTitle } from "@omelora/sunrise";
import { Agreement } from "@/components/clubs/Agreement";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { requireClub } from "@/lib/clubs/access";
import { clock, dollars, longDate } from "@/lib/clubs/domain";
import { isIn, JOIN_CLOSED, joinState, perTicket } from "@/lib/clubs/event-rules";
import { findEvent, projectsFor } from "@/lib/clubs/events";
import { getProfile, isActivated } from "@/lib/clubs/fundraisers";
import { today } from "@/lib/clubs/records";
import { prisma } from "@/lib/prisma";
import { enterEvent } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Join an event" };

/** One shared event, as a club sees it before joining: what we do, what it does, and one short form. */
export default async function EventPage({ params }: { params: Promise<{ team: string; event: string }> }) {
  const { team, event: key } = await params;
  const [me, profile, e] = await Promise.all([requireClub(team), getProfile(team), findEvent(key)]);
  if (!e || (e.status === "draft" && !me.staff)) notFound();
  const pages = (await prisma.clubFundraiser.findMany({ where: { sharedEventId: e.id }, select: { id: true, teamId: true, status: true } })).filter(isIn), mine = pages.find((f) => f.teamId === team);
  if (mine) redirect(`/clubs/${team}/fundraisers/${mine.id}`);
  const projects = await projectsFor(e, team), state = joinState(e, pages.length, today()), fresh = !isActivated(profile), highSchool = profile?.schoolType === "high-school", raises = perTicket(e.priceCents, e.costCents) * e.ticketGoal;
  return (
    <DashboardPage width="lg">
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={`/clubs/${team}`}>{me.club.name}</Link></p>
      <DashboardHeader title={e.title} description={`${longDate(e.eventDate)}${e.startTime ? `, ${clock(e.startTime)}${e.endTime ? ` to ${clock(e.endTime)}` : ""}` : ""}${e.location ? ` at ${e.location}` : ""}`} />
      <Figures large items={[{ label: "A ticket", value: dollars(e.priceCents) }, { label: "Ticket goal", value: String(e.ticketGoal) }, { label: "Estimated proceeds", value: `About ${dollars(Math.floor(raises / 100) * 100)}` }]} />
      <p className="-mt-4 text-base text-muted-foreground">This estimate is after {dollars(e.costCents)} per ticket for the venue and our fiscal sponsor&apos;s 7% fee. </p>
      <p className="-mt-4 text-base text-muted-foreground">Your club&apos;s share of this event is its Team Fundraiser, with its own page, link and total. It counts toward the project&apos;s goal once you&apos;ve sold {e.ticketGoal} tickets.</p>

      <div className="grid gap-10 md:grid-cols-2">
        <section className="flex flex-col gap-3"><SectionTitle>What we provide</SectionTitle><Rows><Row title="Venue booking and payment" /><Row title="A ticket page, link and posters for your club" /><Row title="Online payment processing" /><Row title="Check-in at the event" /></Rows></section>
        <section className="flex flex-col gap-3"><SectionTitle>What your club provides</SectionTitle><Rows><Row title={highSchool ? "Get advisor approval" : "Get school approval"} /><Row title={highSchool ? "Attend with your advisor or another adult" : "Choose one person to lead your group"} text={`We need their details by ${longDate(e.advisorBy)}, and we're happy to help if you're still looking.`} /><Row title={`Aim to bring about ${e.ticketGoal} people`} /><Row title="Arrange transportation for your group" /></Rows></section>
      </div>

      {profile?.advisorDecision === "no" ? <Notice tone="warning">Your advisor has withdrawn approval, so your club can&apos;t join yet. Please speak with them first.</Notice>
        : state !== "open" ? <Notice>{JOIN_CLOSED[state]} <Link className="font-medium text-link underline underline-offset-4" href={`/clubs/${team}/fundraisers/new`}>Plan your own fundraiser</Link>.</Notice>
        : !me.canEdit ? <Notice>A club leader needs to register for this event. We&apos;ll email you once they do.</Notice>
        : <section className="rounded-3xl bg-muted p-6 sm:p-9">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Bring {me.club.name}</h2>
          <p className="mt-2 text-lg text-muted-foreground">Join by {longDate(e.joinBy)} to reserve your club&apos;s spot.</p>
          <ActionForm className="mt-7 gap-7" action={enterEvent.bind(null, team, e.slug)}>
            {fresh && !profile?.schoolType ? <ChoiceGroup legend="School type" columns={3}><Choice name="schoolType" value="college" required>College</Choice><Choice name="schoolType" value="high-school">High school</Choice><Choice name="schoolType" value="other">Other</Choice></ChoiceGroup> : null}
            {fresh ? <Agreement /> : null}
            {projects.length > 1 ? <ChoiceGroup legend="Which project would your club like to support?">{projects.map((p) => <Choice key={p.id} name="projectId" value={p.id} required hint={p.summary}>{p.name}</Choice>)}</ChoiceGroup>
              : <p className="text-base">Your ticket sales will support <strong className="font-medium">{projects[0]?.name}</strong>.</p>}
            <div><SubmitButton size="lg" pending="Joining…">Join {e.title}</SubmitButton></div>
          </ActionForm>
        </section>}
    </DashboardPage>
  );
}
