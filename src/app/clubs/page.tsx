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
        {open ? <p className="text-base text-muted-foreground">{open.clubName} is waiting for our review.</p> : null}
      </DashboardPage>
    );
  }
  if (open?.status === "unverified") return (
    <DashboardPage width="sm">
      <DashboardHeader title="One more step" description={retry ? "We couldn't finish just now, but your answers are saved." : `Finish registering ${open.clubName}. Your answers are saved.`} />
      <div><a className={buttonClasses({ size: "lg" })} href={`/welcome?r=${open.id}`}>Finish registering</a></div>
    </DashboardPage>
  );
  if (open) {
    const project = open.projectId ? await findProject(open.projectId) : null, idea = open.ideaKey ? ideaByKey(open.ideaKey) : null, event = open.sharedEventId ? await findEvent(open.sharedEventId) : null, chat = groupChat(open.schoolType, project?.chatUrl);
    return (
      <DashboardPage>
        <DashboardHeader title={`You're ${event ? "signed up" : "registered"}, ${open.name.split(" ")[0]}`} description={event ? `We'll look over ${open.clubName} and email ${email} when you're in. You don't have to do anything until then.` : `We're looking over ${open.clubName}. We'll email ${email} when it's ready, usually within two days.`} />
        {event && chat ? <section><GroupChat url={chat} highSchool={open.schoolType === "high-school"} /></section> : null}
        <section className="flex flex-col gap-3">
          <SectionTitle>While you wait</SectionTitle>
          <Rows>
            {event ? open.onlinePayments === "yes" ? null : <Row title="Get your school's approval" text={`${open.schoolType === "high-school" ? "Your advisor" : "Your advisor or student activities office"} can say yes. You'll need it before your fundraising link is activated.`} /> : open.onlinePayments === "asking" ? <Row title="Ask your school about online payments" text="Your advisor or student activities office can tell you. You'll need a yes before your fundraiser goes live." /> : null}
            <Row title={open.schoolType === "high-school" ? "Find your advisor" : "Show your advisor how it works"} text={event && open.schoolType === "high-school" ? `We need their name and email by ${longDate(event.advisorBy)}. This page answers what they'll ask, and we'll help if you're stuck.` : open.schoolType === "high-school" ? "High school clubs need one to approve before going live. This page answers what they'll ask." : "One page on the money, the fees and what we ask of a school."} href={`${SITE_URL}/advisors`} />
            {event ? <Row title={`Save the day: ${event.title}, ${longDate(event.eventDate)}`} text="Tell your members, and start a list of who's coming." /> : open.plannedDate ? <Row title={`Your plan: ${idea?.name ?? "a fundraiser"} ${whenText(idea?.kind ?? "", open.plannedDate)}`} text="Check your school calendar, and tell your members to save the day." /> : <Row title={project ? `Pick a day from ${daysText(daysFor(project))}` : "Pick a day"} text="Check your school calendar for a week without exams. Your club is in once it has a day and you've sent us your page." />}
            {project ? <Row title={`Tell your club about ${project.name}`} text={project.summary} href={`${SITE_URL}/projects/${project.slug || project.id}`} /> : null}
          </Rows>
        </section>
        {event ? null : <section className="flex flex-col gap-3">
          <SectionTitle>Ideas to bring to your next meeting</SectionTitle>
          <Rows>{firstIdeas(open.schoolType).map((i) => <Row key={i.key} title={i.name} text={i.summary} side={KIND_LABEL[i.kind]} />)}</Rows>
        </section>}
        <p className="text-base text-muted-foreground">Need help, or typed something wrong? Write to <a className={textLink} href={`mailto:${BRAND.email}`}>{BRAND.email}</a>.</p>
        {project?.bookingUrl && !event ? <p className="text-base text-muted-foreground">Want to plan it together? <a className={textLink} href={project.bookingUrl} target="_blank" rel="noopener noreferrer">Book a short call</a>. You don&apos;t have to wait for us.</p> : null}
      </DashboardPage>
    );
  }
  const declined = registrations.find((r) => r.status === "declined");
  if (await isStaff(email)) redirect("/admin/clubs");
  return (
    <DashboardPage width="sm">
      <DashboardHeader title={declined ? "We couldn't add your club yet" : "You're not in a club yet"} description={declined?.note || (declined ? "We couldn't confirm the details." : "Register your club, or ask one of its leaders to invite you.")} />
      {declined ? <Notice>If something changed, write to <a className={textLink} href={`mailto:${BRAND.email}`}>{BRAND.email}</a>.</Notice> : null}
      <div><Link className={buttonClasses({ size: "lg" })} href="/join">Register a club</Link></div>
    </DashboardPage>
  );
}
