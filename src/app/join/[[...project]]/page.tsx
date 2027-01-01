import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@omelora/sunrise";
import { FormIntro, FormLinks, FormPage } from "@omelora/sunrise/forms";
import { auth } from "@/auth";
import { clubsOf } from "@/lib/clubs/access";
import { available, firstIdeas, type SchoolType } from "@/lib/clubs/catalog";
import { daysText, openDays } from "@/lib/clubs/commit";
import { hours, dollars, longDate } from "@/lib/clubs/domain";
import { findEvent } from "@/lib/clubs/events";
import { clubFromInvite, findProject, openProjects, today } from "@/lib/clubs/records";
import { prisma } from "@/lib/prisma";
import { GROUP_CHAT_URL, HIGH_SCHOOL_CHAT_URL, SITE_URL } from "@/lib/urls";
import { JoinForm, type Dates } from "./JoinForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Register your club" }, description: "Register your student club to fundraise for education projects. Registration takes a few minutes and only needs to be completed once." };

type Props = { params: Promise<{ project?: string[] }>; searchParams: Promise<Record<string, string | undefined>> };

/** "Club Sign-Ups: Ice Skating Fundraiser 2027" */
const clubSignUps = (e: { title: string; eventDate: string }) => { const year = e.eventDate.slice(0, 4); return <>Club Sign-Ups: <span className="srf-together">{e.title}{e.title.includes(year) ? "" : ` ${year}`}</span></>; };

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
  const chatAfter = !!GROUP_CHAT_URL || !!event?.chatUrl || (event?.projectIds.every((id) => open.some((p) => p.id === id && p.chatUrl)) ?? false);
  const supports = event ? event.projectIds.flatMap((id) => open.filter((p) => p.id === id)).map((p) => ({ title: p.name, text: p.summary, href: `${SITE_URL}/projects/${encodeURIComponent(p.slug || p.id)}` })) : [];
  return (
    <FormPage
      title={invite ? `${invite.club.name}, let's fundraise together` : event ? clubSignUps(event) : "Register your club"}
      action={<Link className="srf-share" href="/signin">Sign in</Link>}
    >
      <FormIntro lead={event ? <>{longDate(event.eventDate)}{event.startTime ? `, ${hours(event)}` : ""}<br />{event.location}</> : undefined}>
        {query.event && !event ? <p role="status">Registration for that event has closed, but you can still register your club for the next one.</p> : null}
        {code && !invite ? <p role="status">That invitation link is no longer valid, but you can still register here. We&apos;ll review your registration within a couple of days.</p> : null}
        {event ? <>
          <p>We&apos;re a youth-led organization dedicated to removing barriers to education by providing schools and learning centers with books, technology, and other essential resources. This fundraiser brings student clubs together to support the children and students at our partner learning centers.</p>
          {supports.length ? <><p>{supports.length === 1 ? "Your club will raise funds for this project:" : "Your club will choose one of these projects to raise funds for:"}</p><FormLinks items={supports} /></> : null}
          <p>We book the venue and create your club&apos;s ticket page, and your club sells {dollars(event.priceCents)} tickets to members, friends and family. Every ticket you sell counts toward your club&apos;s total.</p>
          <p>Please register by {longDate(event.joinBy)}.{chatAfter ? " Once you've registered, you'll receive a QR code and a link to join our Instagram group chat." : ""}</p>
        </> : closed ? <p>Registration for this project has closed, but you&apos;re welcome to register for the next one.</p>
          : project ? <p>We partner with learning centers to identify what their students need, and student clubs raise the funds to provide it. Your club will begin by supporting <strong>{project.name}</strong>.{project.summary ? ` ${project.summary}` : ""}</p>
          : <p>Register once, and your club can join any of our projects.</p>}
      </FormIntro>
      <JoinForm siteUrl={SITE_URL} chatUrl={event ? "" : project?.chatUrl || GROUP_CHAT_URL} highSchoolChatUrl={HIGH_SCHOOL_CHAT_URL} dates={dates} projectId={closed ? "" : project?.id ?? ""} event={event ? { id: event.id, title: event.title, advisorBy: longDate(event.advisorBy), projects: event.projectIds.flatMap((id) => open.filter((p) => p.id === id)).map(({ id, name }) => ({ id, name })) } : null} invite={invite ? { code: invite.code, clubName: invite.club.name, location: invite.club.location } : null} />
      <p className="srf-legal">{BRAND.legalLine} <a href={`${SITE_URL}/clubs`}>How club fundraising works</a>, <a href={`${SITE_URL}/fiscal-sponsorship`}>fiscal sponsorship</a>, <a href={`${SITE_URL}/about`}>our story</a>, <a href={`${SITE_URL}/advisors`}>for advisors and parents</a>, <a href={`${SITE_URL}/privacy`}>privacy</a>.</p>
    </FormPage>
  );
}
