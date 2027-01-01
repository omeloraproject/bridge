import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { withLock } from "./db";
import { roster } from "./guest-rules";
import { ClubError } from "./registration";

type Scope = { /** One club's page. */ fundraiserId?: string; /** Every club in the event. */ sharedEventId?: string };
const within = (s: Scope): Prisma.ClubFundraiserWhereInput => (s.fundraiserId ? { id: s.fundraiserId } : { sharedEventId: s.sharedEventId ?? "none" });

/** Everyone coming, club by club. A cancelled page's buyers are getting their money back, so they aren't on it. */
export async function guestLists(scope: Scope) {
  const pages = await prisma.clubFundraiser.findMany({ where: { ...within(scope), status: { not: "cancelled" } }, select: { id: true, teamName: true, signups: { include: { guests: true } }, payments: { include: { lines: true } } }, orderBy: { teamName: "asc" } });
  return pages.map((f) => ({ fundraiserId: f.id, club: f.teamName, ...roster(f.signups, f.payments) }));
}
export type GuestLists = Awaited<ReturnType<typeof guestLists>>;

const gone = () => new ClubError("That guest is no longer on the list. Please refresh the page.");
/** Change one person, but only inside the club or event this login is for. */
async function change(scope: Scope, id: string, data: Prisma.ClubGuestUpdateManyMutationInput) {
  const { count } = await prisma.clubGuest.updateMany({ where: { id, signup: { fundraiser: within(scope) } }, data });
  if (!count) throw gone();
}
export const arrived = (scope: Scope, id: string, here: boolean, by: string) => change(scope, id, here ? { arrivedAt: new Date(), arrivedBy: by } : { arrivedAt: null, arrivedBy: null });
export const formSigned = (scope: Scope, id: string, signed: boolean, by: string) => change(scope, id, signed ? { formSignedAt: new Date(), formSignedBy: by } : { formSignedAt: null, formSignedBy: null });

export type Named = { firstName: string; lastName: string; member: boolean | null; withMember: string };
function check(n: Named) {
  if (!n.firstName || !n.lastName) throw new ClubError("Enter a first and last name.");
  return { firstName: n.firstName, lastName: n.lastName, member: n.member, withMember: n.member ? null : n.withMember || null };
}
export const rename = (scope: Scope, id: string, n: Named) => change(scope, id, check(n));

/** Say whose ticket it is, when someone paid without the form or for more people than they named. */
export async function nameTicket(scope: Scope, paymentId: string, n: Named) {
  const values = check(n);
  await withLock(`guests:${paymentId}`, async (tx) => {
    const p = await tx.clubPayment.findFirst({ where: { id: paymentId, fundraiser: within(scope) }, include: { lines: true, fundraiser: { select: { signups: { include: { guests: true } }, payments: { include: { lines: true } } } } } });
    const open = p && roster(p.fundraiser.signups, p.fundraiser.payments).unnamed.find((u) => u.paymentId === p.id);
    if (!p || !open) throw new ClubError("Every ticket from this payment already has a name.");
    let signupId = p.signupId;
    if (!signupId) {
      signupId = (await tx.clubSignup.create({ data: { token: randomBytes(24).toString("base64url"), fundraiserId: p.fundraiserId, email: p.buyerEmail } })).id;
      await tx.clubPayment.update({ where: { id: p.id }, data: { signupId } });
    }
    await tx.clubGuest.create({ data: { ...values, signupId, sort: await tx.clubGuest.count({ where: { signupId } }), ...(open.here ? { arrivedAt: new Date() } : {}) } });
  });
}

/** One change to the list. It comes from the browser, so every part is checked again here. */
export type GuestChange = { do: "here" | "line" | "form"; id: string; on: boolean } | ({ do: "rename" | "name"; id: string } & Named);
export async function applyChange(scope: Scope, c: GuestChange, by: string) {
  const id = String(c.id), text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  switch (c.do) {
    case "here": return arrived(scope, id, c.on === true, by);
    case "form": return formSigned(scope, id, c.on === true, by);
    case "line": { await prisma.clubOrderLine.updateMany({ where: { id, payment: { fundraiser: within(scope) } }, data: c.on === true ? { fulfilledAt: new Date(), fulfilledBy: by } : { fulfilledAt: null, fulfilledBy: null } }); return; }
    case "rename": case "name": {
      const n = { firstName: text(c.firstName, 60), lastName: text(c.lastName, 60), member: typeof c.member === "boolean" ? c.member : null, withMember: text(c.withMember, 80) };
      return c.do === "rename" ? rename(scope, id, n) : nameTicket(scope, id, n);
    }
    default: throw gone();
  }
}
