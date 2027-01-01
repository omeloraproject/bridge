import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { Closing } from "./close-out";
import { inviteLinks, toFollowUp } from "./invites";
import { photosOwed } from "./photos";
import { projectCards, type ProjectCard } from "./project-health";
import { openProjects } from "./records";

/** A club to message today: its day to be asked has come, or it's overdue and nobody has written to it or planned a day for it. */
const toAsk = (c: Closing, day: string, overdue = c.late) => !c.settled && (c.on <= day || (overdue && !c.contactedOn && !c.note.text));

/** Everything waiting on staff. To do lists it and Home counts it, so the two always agree. */
export const staffTodo = cache(async (day: string) => {
  const [cards, invited, registrations, fundraisers, costs, photos] = await Promise.all([
    projectCards(day), openProjects().then(([project]) => (project ? inviteLinks(project) : [])),
    prisma.clubRegistration.findMany({ where: { status: "pending" }, orderBy: { verifiedAt: "asc" } }),
    prisma.clubFundraiser.findMany({ where: { OR: [{ status: "in_review" }, { status: "approved", publishError: { not: null } }] }, orderBy: { submittedAt: "asc" } }),
    prisma.clubCost.findMany({ where: { status: { in: ["requested", "approved"] } }, include: { fundraiser: { select: { title: true, teamName: true } } }, orderBy: { createdAt: "asc" } }), photosOwed(day),
  ]);
  const ask = cards.map((card): { card: ProjectCard; clubs: Closing[] } => ({ card, clubs: [...card.closing.filter((c) => toAsk(c, day)), ...card.owing.filter((c) => toAsk(c, day, true))] })).filter((x) => x.clubs.length);
  const quiet = toFollowUp(invited, day).length;
  return { registrations, fundraisers, costs, ask, quiet, photos, count: registrations.length + fundraisers.length + costs.length + ask.reduce((n, x) => n + x.clubs.length, 0) + quiet + photos.length };
});
