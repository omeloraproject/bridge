import Link from "next/link";
import { redirect } from "next/navigation";
import { BRAND, buttonClasses, DashboardHeader, DashboardPage, Notice, Row, Rows, SectionTitle, textLink } from "@omelora/sunrise";
import { GroupChat } from "@/components/clubs/GroupChat";
import { prisma } from "@/lib/prisma";
import { clubsOf, isStaff, requireEmail } from "@/lib/clubs/access";
import { firstIdeas, ideaByKey } from "@/lib/clubs/catalog";
import { daysFor, daysText, whenText } from "@/lib/clubs/commit";
import { KIND_LABEL, longDate } from "@/lib/clubs/domain";
import { findEvent } from "@/lib/clubs/events";
import { clubsNamed, findProject } from "@/lib/clubs/records";
import { groupChat, SITE_URL } from "@/lib/urls";

export const dynamic = "force-dynamic";

/** Straight into someone's only club, or a list, or where their registration stands. */
export default async function ClubsPage({ searchParams }: { searchParams: Promise<{ retry?: string }> }) {
  const [{ retry }, email] = await Promise.all([searchParams, requireEmail("/clubs")]);
  const [mine, registrations] = await Promise.all([clubsOf(email), prisma.clubRegistration.findMany({ where: { email }, orderBy: { createdAt: "desc" }, take: 5 })]);
  const open = registrations.find((r) => r.status === "pending" || r.status === "unverified");
  if (mine.size === 1 && !open) redirect(`/clubs/${[...mine.keys()][0]}`);

  if (mine.size) {
    const clubs = await clubsNamed([...mine.keys()]);
    return (
      <DashboardPage>
        <DashboardHeader title="Your clubs" />
        <Rows>{clubs.map((c) => <Row key={c.id} link={Link} href={`/clubs/${c.id}`} title={c.name} text={c.location} side={mine.get(c.id) === "advisor" ? "Advisor" : undefined} />)}</Rows>
        {open ? <p className="text-base text-muted-foreground">{open.clubName} is awaiting our review.</p> : null}
      </DashboardPage>
    );
  }
  if (open?.status === "unverified") return (
    <DashboardPage width="sm">
      <DashboardHeader title="One more step" description={retry ? "We couldn't complete your registration, but your answers have been saved." : `Finish registering ${open.clubName}. Your answers are saved.`} />
      <div><a className={buttonClasses({ size: "lg" })} href={`/welcome?r=${open.id}`}>Finish registering</a></div>
    </DashboardPage>
  );
  if (open) {
    const project = open.projectId ? await findProject(open.projectId) : null, idea = open.ideaKey ? ideaByKey(open.ideaKey) : null, event = open.sharedEventId ? await findEvent(open.sharedEventId) : null, chat = groupChat(open.schoolType, project?.chatUrl, event?.chatUrl);
    return (
      <DashboardPage>
        <DashboardHeader title={`Thank you for registering, ${open.name.split(" ")[0]}`} description={event ? `We're reviewing ${open.clubName}'s registration and will email ${email} once it's approved. There's nothing else you need to do until then.` : `We're reviewing ${open.clubName}'s registration and will email ${email} once it's approved, usually within two days.`} />
        {event && chat ? <section><GroupChat url={chat} highSchool={open.schoolType === "high-school"} /></section> : null}
        <section className="flex flex-col gap-3">
          <SectionTitle>While you wait</SectionTitle>
          <Rows>
            {event ? open.onlinePayments === "yes" ? null : <Row title="Get your school's approval" text={`${open.schoolType === "high-school" ? "Your advisor" : "Your advisor or student activities office"} can provide this, and it's required before your fundraising link is activated.`} /> : open.onlinePayments === "asking" ? <Row title="Ask your school about online payments" text="Your advisor or student activities office can let you know. School approval is required before your fundraiser is published." /> : null}
            <Row title={open.schoolType === "high-school" ? "Find your advisor" : "Show your advisor how it works"} text={event && open.schoolType === "high-school" ? `We'll need their name and email address by ${longDate(event.advisorBy)}. This page answers common questions from advisors, and we're happy to help if you're still looking.` : open.schoolType === "high-school" ? "High school clubs need advisor approval before publishing a fundraiser. This page answers common questions from advisors." : "This page explains how funds are managed, applicable fees and what we ask of schools."} href={`${SITE_URL}/advisors`} />
            {event ? <Row title={`Save the date: ${event.title}, ${longDate(event.eventDate)}`} text="Let your members know, and begin a list of who plans to attend." /> : open.plannedDate ? <Row title={`Your plan: ${idea?.name ?? "a fundraiser"} ${whenText(idea?.kind ?? "", open.plannedDate)}`} text="Check your school calendar, and ask your members to save the date." /> : <Row title={project ? `Choose a date from ${daysText(daysFor(project))}` : "Choose a date"} text="Look for a week without exams on your school calendar. Your spot is confirmed once you've chosen a date and submitted your page." />}
            {project ? <Row title={`Tell your club about ${project.name}`} text={project.summary} href={`${SITE_URL}/projects/${project.slug || project.id}`} /> : null}
          </Rows>
        </section>
        {event ? null : <section className="flex flex-col gap-3">
          <SectionTitle>Ideas for your next meeting</SectionTitle>
          <Rows>{firstIdeas(open.schoolType).map((i) => <Row key={i.key} title={i.name} text={i.summary} side={KIND_LABEL[i.kind]} />)}</Rows>
        </section>}
        <p className="text-base text-muted-foreground">If you need help or would like to correct your registration, email <a className={textLink} href={`mailto:${BRAND.email}`}>{BRAND.email}</a>.</p>
        {project?.bookingUrl && !event ? <p className="text-base text-muted-foreground">Would you like to plan together? <a className={textLink} href={project.bookingUrl} target="_blank" rel="noopener noreferrer">Book a brief call</a> at any time.</p> : null}
      </DashboardPage>
    );
  }
  const declined = registrations.find((r) => r.status === "declined");
  if (await isStaff(email)) redirect("/admin/clubs");
  return (
    <DashboardPage width="sm">
      <DashboardHeader title={declined ? "We weren't able to approve your club" : "You haven't joined a club yet"} description={declined?.note || (declined ? "We couldn't confirm your registration details." : "Register your club, or ask one of its leaders for an invitation.")} />
      {declined ? <Notice>If your details have changed, email <a className={textLink} href={`mailto:${BRAND.email}`}>{BRAND.email}</a>.</Notice> : null}
      <div><Link className={buttonClasses({ size: "lg" })} href="/join">Register a club</Link></div>
    </DashboardPage>
  );
}
