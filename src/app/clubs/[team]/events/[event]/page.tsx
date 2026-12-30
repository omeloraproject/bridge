import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Choice, ChoiceGroup, DashboardHeader, DashboardPage, Figures, Notice, Row, Rows, SectionTitle } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { requireClub } from "@/lib/clubs/access";
import { clock, dollars, longDate } from "@/lib/clubs/domain";
import { isIn, JOIN_CLOSED, joinState, perTicket } from "@/lib/clubs/event-rules";
import { findEvent, projectsFor } from "@/lib/clubs/events";
import { getProfile, isActivated } from "@/lib/clubs/fundraisers";
import { today } from "@/lib/clubs/records";
import { POLICY } from "@/lib/clubs/policy";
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
      <Figures large items={[{ label: "A ticket", value: dollars(e.priceCents) }, { label: "Tickets to aim for", value: String(e.ticketGoal) }, { label: "Raised if you get there", value: `About ${dollars(Math.floor(raises / 100) * 100)}` }]} />
      <p className="-mt-4 text-base text-muted-foreground">That&apos;s after {dollars(e.costCents)} a ticket for the venue and Hack Club&apos;s 7%. Hack Club holds our money. Everything your club raises is counted under your club&apos;s name.</p>

      <div className="grid gap-10 md:grid-cols-2">
        <section className="flex flex-col gap-3"><SectionTitle>What we do</SectionTitle><Rows><Row title="Book and pay for the place" /><Row title="Make your page, link and posters" /><Row title="Take every payment online" /><Row title="Run the door" /></Rows></section>
        <section className="flex flex-col gap-3"><SectionTitle>What your club does</SectionTitle><Rows><Row title={highSchool ? "Get your advisor's yes" : "Get your school's yes"} /><Row title={highSchool ? "Bring your advisor or another adult" : "Have one person lead your group"} text={`Tell us who by ${longDate(e.advisorBy)}. We'll help if you need it.`} /><Row title={`Bring about ${e.ticketGoal} people`} /><Row title="Get your group there and back" /></Rows></section>
      </div>

      {profile?.advisorDecision === "no" ? <Notice tone="warning">Your advisor asked us to stop, so your club can&apos;t join yet. Talk to them first.</Notice>
        : state !== "open" ? <Notice>{JOIN_CLOSED[state]} <Link className="font-medium text-link underline underline-offset-4" href={`/clubs/${team}/fundraisers/new`}>Plan your own fundraiser</Link>.</Notice>
        : !me.canEdit ? <Notice>A leader of the club has to join. We&apos;ll email you when they do.</Notice>
        : <section className="rounded-3xl bg-muted p-6 sm:p-9">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Bring {me.club.name}</h2>
          <p className="mt-2 text-lg text-muted-foreground">Join by {longDate(e.joinBy)}. That&apos;s all we need today.</p>
          <ActionForm className="mt-7 gap-7" action={enterEvent.bind(null, team, e.slug)}>
            {fresh && !profile?.schoolType ? <ChoiceGroup legend="What kind of school?" columns={3}><Choice name="schoolType" value="college" required>College</Choice><Choice name="schoolType" value="high-school">High school</Choice><Choice name="schoolType" value="other">Other</Choice></ChoiceGroup> : null}
            {fresh ? <ChoiceGroup legend="Can your club take payments online?" hint={POLICY.short}><Choice name="onlinePayments" value="yes" required>Yes, our school allows it</Choice><Choice name="onlinePayments" value="asking" hint="Join now, and ask before your page opens.">We need to ask</Choice></ChoiceGroup> : null}
            {projects.length > 1 ? <ChoiceGroup legend="Which project is your club raising money for?">{projects.map((p) => <Choice key={p.id} name="projectId" value={p.id} required hint={p.summary}>{p.name}</Choice>)}</ChoiceGroup>
              : <p className="text-base">Your tickets raise money for <strong className="font-medium">{projects[0]?.name}</strong>.</p>}
            <div><SubmitButton size="lg" pending="Joining…">Join {e.title}</SubmitButton></div>
          </ActionForm>
        </section>}
    </DashboardPage>
  );
}
