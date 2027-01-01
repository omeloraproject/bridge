import "server-only";
import { BRAND } from "@omelora/sunrise/brand";
import { contactLine, contactsByClub } from "./access";
import { daysFor, daysText } from "./commit";
import { hours, longDate } from "./domain";
import { addDays } from "./follow-up";
import { allClubs, clubsNamed, links, read, str, type Project } from "./records";
import { nextFor } from "./events";
import type { SharedEvent } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BRIDGE_URL } from "@/lib/urls";

export type InviteLink = { id: string; teamId: string; name: string; /** The liaison who can pass it on. */ term: string; sentOn: string; joined: boolean; /** We've worked with this club on a project before. */ returning: boolean; /** Days to wait before asking again. */ wait: number; url: string; /** Who to send it to: a leader we know, or the club's Instagram. */ contact: string };

/** Each club's own link to a project, or to the Fundraiser it can join there. Its first leader is approved automatically. */
export async function inviteLinks(project: Project): Promise<InviteLink[]> {
  const [rows, history, known, event, people] = await Promise.all([read("Recruitments"), read("Teams History"), allClubs(), nextFor(project.id), contactsByClub()]);
  // While a Fundraiser is open, a link made on the Invite page is saved under that Fundraiser's project. Those have no key, unlike the clubs we were given in lists.
  const ours = (r: (typeof rows)[number], id: string) => id === project.id || (!!event?.projectIds.includes(id) && !str(r.fields.Key));
  const mine = rows.filter((r) => !str(r.fields.Key).startsWith("application:") && links(r.fields.Project).length === 1 && ours(r, links(r.fields.Project)[0]) && links(r.fields.Team).length === 1);
  const names = new Map(known.map((c) => [c.id, c])), missing = mine.map((r) => links(r.fields.Team)[0]).filter((id) => !names.has(id));
  if (missing.length) for (const c of await clubsNamed(missing)) names.set(c.id, c);
  const returning = new Set(history.flatMap((h) => links(h.fields.Team)));
  const joined = new Set(history.filter((h) => links(h.fields.Project).includes(project.id)).flatMap((h) => links(h.fields.Team)));
  // A club can join the Fundraiser for one of its other projects, which is still a yes.
  if (event) for (const f of await prisma.clubFundraiser.findMany({ where: { sharedEventId: event.id, status: { not: "cancelled" } }, select: { teamId: true } })) joined.add(f.teamId);
  return mine.flatMap((r) => {
    const teamId = links(r.fields.Team)[0], club = names.get(teamId);
    return club ? [{ id: r.id, teamId, name: club.name, contact: contactLine(people.get(teamId)) || (club.instagram && `@${club.instagram} on Instagram`), term: links(r.fields["Liaison Term"])[0] ?? "", sentOn: str(r.fields["Distribution Date"]), joined: joined.has(teamId), returning: returning.has(teamId), wait: event ? 3 : 7, url: inviteUrl(r.id, project, event) }] : [];
  });
}
/** Every club in a Fundraiser, including ones that joined without a link of their own. */
export const clubsIn = (eventId: string) => prisma.clubFundraiser.count({ where: { sharedEventId: eventId, status: { not: "cancelled" } } });
/** Links nobody has sent yet. */
export const toSend = (all: InviteLink[]) => all.filter((x) => !x.sentOn && !x.joined);

/** When to ask again: after a week, or after three days while a Fundraiser's registration is open. */
export const followUpOn = (x: InviteLink) => (x.sentOn && !x.joined ? addDays(x.sentOn, x.wait) : "");
/** Links that are due for a follow-up, to clubs that haven't joined. */
export const toFollowUp = (all: InviteLink[], day: string) => all.filter((x) => { const on = followUpOn(x); return on && on <= day; });

const inviteUrl = (recordId: string, project: Project, event: SharedEvent | null) => (event ? `${BRIDGE_URL}/join?event=${event.slug}&invite=${recordId.slice(3)}` : `${BRIDGE_URL}/join/${project.slug || project.id}?invite=${recordId.slice(3)}`);
/** The day, the time and the place, in one phrase. */
export const when = (e: SharedEvent) => `${longDate(e.eventDate)}${e.startTime ? `, from ${hours(e)}` : ""}${e.location ? `, at ${e.location}` : ""}`;
/** What proceeds go to, by name: our project, "Build a computer lab". */
export function support(event: SharedEvent, projects: Project[]) {
  const names = event.projectIds.flatMap((id) => projects.find((p) => p.id === id)?.name ?? []).map((n) => `\u201c${n}\u201d`);
  return names.length ? `our ${names.length === 1 ? "project" : "projects"}, ${new Intl.ListFormat("en-US").format(names)}` : "our projects";
}
export const daysOpen = (project: Project) => daysText(daysFor(project)) || "any date while it's open";
/** What to send one club with its own link. A club we've worked with is thanked instead of told who we are. */
export const clubMessage = ({ name, url, returning, project, event, projects }: Pick<InviteLink, "name" | "url" | "returning"> & { project: Project; event: SharedEvent | null; projects: Project[] }) => `Hi ${name}! ${returning ? "Thank you again for working with us." : `We're ${BRAND.name}, a youth-led nonprofit project.`} ${event
  ? `Would your club like to join our ${event.title} on ${when(event)}? We book the venue and create your ticket page, and each club aims to sell ${event.ticketGoal} tickets to members, friends and family. Proceeds go to ${support(event, projects)}. There's no cost to your club, and registration closes ${longDate(event.joinBy)}. If anything would make it difficult to take part, just reply and we'll be happy to help.`
  : `Would your club like to host a fundraiser with us for our project, \u201c${project.name}\u201d? A first fundraiser takes about a week, and there's no cost to your club. You'll choose a date from ${daysOpen(project)} when you register.`} This link is just for your club: ${url}`;
export { inviteUrl };
