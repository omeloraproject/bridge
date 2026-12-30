import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { AuthCard, BRAND, buttonClasses, textLink } from "@omelora/sunrise";
import { auth } from "@/auth";
import { clubsOf } from "@/lib/clubs/access";
import { available, firstIdeas, type SchoolType } from "@/lib/clubs/catalog";
import { daysText, openDays } from "@/lib/clubs/commit";
import { clock, dollars, longDate } from "@/lib/clubs/domain";
import { findEvent } from "@/lib/clubs/events";
import { clubFromInvite, findProject, openProjects, today } from "@/lib/clubs/records";
import { prisma } from "@/lib/prisma";
import { GROUP_CHAT_URL, HIGH_SCHOOL_CHAT_URL, SITE_URL } from "@/lib/urls";
import { JoinForm, type Dates } from "./JoinForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Register your club" }, description: "Bring your club in. It takes about three minutes, and you only do it once." };

/** The same three photos as the site's page for clubs. */
const PHOTOS = [
  { src: "/photos/fall-table.webp", alt: "Three Columbia UNICEF members at their fall fundraiser table" },
  { src: "/photos/houston-drive.webp", alt: "Volunteers sorting supplies at a drive in Houston" },
  { src: "/photos/valentines-table.webp", alt: "Four Columbia UNICEF members at their Valentine's Day fundraiser table" },
];

type Props = { params: Promise<{ project?: string[] }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function JoinPage({ params, searchParams }: Props) {
  if (process.env.CLUBS_ENABLED !== "1") notFound();
  const [{ project: path }, query] = await Promise.all([params, searchParams]);
  if (path && path.length > 1) notFound();
  const code = query.invite ?? query.team ?? query.club;
  const invite = await clubFromInvite(code);
  // An invite knows its project. Otherwise use the one in the address, or the only one open.
  const [open, found] = await Promise.all([openProjects(), query.event ? findEvent(query.event) : null]);
  // A shared event's link. With several projects, the club picks one when it joins.
  const event = found?.status === "open" && found.joinBy >= today() ? found : null;
  const asked = event ? (event.projectIds.length === 1 ? event.projectIds[0] : undefined) : invite?.projectId ?? path?.[0];
  const project = asked ? await findProject(asked) : open.length === 1 && !event ? open[0] : null;
  if (path?.[0] && !project) notFound();

  const email = (await auth())?.user?.email?.toLowerCase();
  if (email) {
    const mine = [...(await clubsOf(email))].filter(([, as]) => as === "leader").map(([id]) => id);
    // Already registered. Joining another project is one button in their workspace.
    if (mine.length) redirect(mine.length === 1 ? event ? `/clubs/${mine[0]}/events/${event.slug}` : `/clubs/${mine[0]}${project ? `?join=${project.id}` : ""}` : "/clubs");
  }

  const closed = !!project && !project.open, day = today(), days = project && !closed && !event ? openDays(project, day) : [];
  let dates: Dates | null = null;
  if (project && days.length) {
    const settings = await prisma.clubCatalogSetting.findMany();
    const ideas = (school: SchoolType) => { const allowed = available(settings, project.id, school); return firstIdeas(school).filter((i) => allowed.includes(i)).map(({ key, name, summary, kind, weeks }) => ({ key, name, summary, kind, weeks })); };
    dates = { days, text: daysText(days), today: day, ideas: { college: ideas("college"), "high-school": ideas("high-school"), other: ideas("other") } };
  }
  return (
    <AuthCard
      wide
      photos={PHOTOS}
      photosCaption="Columbia UNICEF, a student club that raises money with us, at two of its fundraisers. In the middle, volunteers at a supply drive in Houston."
      title={invite ? `${invite.club.name}, let's fundraise together` : event ? `Join ${event.title}` : "Register your club"}
      description={event ? <><strong className="font-medium text-foreground">{longDate(event.eventDate)}{event.startTime ? `, ${clock(event.startTime)}` : ""}</strong> at {event.location}. Omelora books the place and makes your page. Your club sells {dollars(event.priceCents)} tickets and brings its people. Sign up by {longDate(event.joinBy)}.{GROUP_CHAT_URL || event.projectIds.every((id) => open.some((p) => p.id === id && p.chatUrl)) ? " Once you sign up, you'll get a QR code and link to join our Instagram group chat." : ""}</> : closed ? "Sign-ups for this project have closed, but you can register for the next one." : project ? <>Omelora is run by students. We find out what a learning center needs, and clubs raise the money for it.{" "}You&apos;ll start with <strong className="font-medium text-foreground">{project.name}</strong>.{project.summary ? <> {project.summary}</> : null}</> : "Register once, and your club can join any project after that."}
      actions={<Link className={buttonClasses({ variant: "ghost" })} href="/signin">Sign in</Link>}
      footer={<div className="flex flex-col gap-4"><p>Already registered? <Link className={textLink} href="/signin">Sign in</Link>. Not sure yet? <a className={textLink} href={`${SITE_URL}/clubs`}>See how it works</a>.</p>
        <p>{BRAND.legalLine} <a className={textLink} href={`${SITE_URL}/fiscal-sponsorship`}>How the money moves</a>, <a className={textLink} href={`${SITE_URL}/about`}>why we exist</a>, <a className={textLink} href={`${SITE_URL}/advisors`}>for advisors and parents</a>, <a className={textLink} href={`${SITE_URL}/privacy`}>privacy</a>.</p></div>}
    >
      {query.event && !event ? <p role="status" className="text-base text-muted-foreground">Sign-ups for that event have closed, but you can still register your club for the next one.</p> : null}
      {code && !invite ? <p role="status" className="text-base text-muted-foreground">That invite link doesn&apos;t work anymore, but you can still register here. We&apos;ll look at it within a couple of days.</p> : null}
      <JoinForm siteUrl={SITE_URL} chatUrl={event ? "" : project?.chatUrl || GROUP_CHAT_URL} highSchoolChatUrl={HIGH_SCHOOL_CHAT_URL} dates={dates} projectId={closed ? "" : project?.id ?? ""} event={event ? { id: event.id, title: event.title, advisorBy: longDate(event.advisorBy), projects: event.projectIds.flatMap((id) => open.filter((p) => p.id === id)).map(({ id, name }) => ({ id, name })) } : null} invite={invite ? { code: invite.code, clubName: invite.club.name, location: invite.club.location } : null} />
    </AuthCard>
  );
}
