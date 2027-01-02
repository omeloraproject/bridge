import "server-only";
import { cache } from "react";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getPersonByEmailDirect } from "@/lib/airtable/people";
import { prisma } from "@/lib/prisma";
import { getClub, links, read, readFresh, str, today, type Club } from "./records";

const checked = new Map<string, { staff: boolean; at: number }>();
/**
 * Staff can approve, publish and see money for every club. Checked against Airtable, not the saved session. Anything that
 * saves asks each time. Opening a page can use an answer from the last ten minutes, and one older than a minute is checked
 * again once the page has been sent, so pages don't wait on it.
 */
export async function isStaff(email: string, { recent = false } = {}) {
  const key = email.toLowerCase(), last = checked.get(key);
  const ask = async () => { const staff = await askStaff(email); checked.set(key, { staff, at: Date.now() }); return staff; };
  const age = last ? Date.now() - last.at : Infinity;
  if (!recent || !last || age > (last.staff ? 600_000 : 60_000)) return ask();
  if (age > 60_000) after(() => ask().catch((error) => console.error("[clubs] checking staff", error)));
  return last.staff;
}
async function askStaff(email: string) {
  const listed = (process.env.CLUB_ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (listed.includes(email.toLowerCase())) return true;
  return (await getPersonByEmailDirect(email))?.role === "Executive Director";
}

export type Membership = { teamId: string; as: "leader" | "advisor"; termId: string; name: string; email: string; since: string };
const running = (f: Record<string, unknown>, now: string) => !!str(f["Start Date"]) && str(f["Start Date"]) <= now && (!str(f["End Date"]) || str(f["End Date"]) > now);

/** Every current leader and advisor, for every club. */
export async function memberships({ fresh = false } = {}): Promise<Membership[]> {
  const get = fresh ? readFresh : read;
  const [captains, terms, advisors, advisorTerms] = await Promise.all([get("Captains"), get("Captains History"), get("Advisors"), get("Advisors History")]);
  const now = today();
  const list = (people: typeof captains, rows: typeof terms, link: string, approved: string, as: Membership["as"]) => {
    const byId = new Map(people.map((p) => [p.id, p.fields]));
    return rows.filter((r) => str(r.fields[approved]).toLowerCase() === "approved" && running(r.fields, now)).flatMap((r) =>
      links(r.fields[link]).flatMap((personId) => links(r.fields.Team).flatMap((teamId) => {
        const person = byId.get(personId), email = str(person?.Email).toLowerCase();
        return email ? [{ teamId, as, termId: r.id, name: str(person?.Name) || email, email, since: str(r.fields["Start Date"]) }] : [];
      })));
  };
  return [...list(captains, terms, "Captain", "Access Status", "leader"), ...list(advisors, advisorTerms, "Advisor", "Verification", "advisor")];
}

export const contactLine = (people: { name: string; email: string }[] = []) => people.map((c) => [c.name, c.email].filter(Boolean).join(", ")).join("; ");
/** Everyone we have on file for each club, whether or not they can sign in. For staff only, because these are mostly students. */
export async function contactsByClub(): Promise<Map<string, { name: string; email: string }[]>> {
  const [captains, terms] = await Promise.all([read("Captains"), read("Captains History")]), now = today(), byId = new Map(captains.map((p) => [p.id, p.fields])), clubs = new Map<string, { name: string; email: string }[]>();
  for (const r of terms) if (!str(r.fields["End Date"]) || str(r.fields["End Date"]) > now) for (const teamId of links(r.fields.Team)) for (const id of links(r.fields.Captain)) {
    const person = byId.get(id), name = str(person?.Name), email = str(person?.Email), known = clubs.get(teamId) ?? [];
    if ((name || email) && !known.some((k) => k.name === name && k.email === email)) clubs.set(teamId, [...known, { name, email }]);
  }
  return clubs;
}

/** Someone's clubs. Leading beats advising when they do both. */
export async function clubsOf(email: string, options?: { fresh?: boolean }) {
  const mine = new Map<string, Membership["as"]>();
  const [all, named] = await Promise.all([memberships(options), prisma.clubProfile.findMany({ where: { advisorEmail: email.toLowerCase() }, select: { teamId: true } })]);
  for (const m of all) if (m.email === email.toLowerCase() && mine.get(m.teamId) !== "leader") mine.set(m.teamId, m.as);
  // A leader can name an advisor in the club's details. That's enough to look, never to change anything.
  for (const { teamId } of named) if (!mine.has(teamId)) mine.set(teamId, "advisor");
  return mine;
}
/** One row per leader, even if they have a term for each project. */
export async function leadersOf(teamId: string, options?: { fresh?: boolean }) {
  const byEmail = new Map<string, Membership & { termIds: string[] }>();
  for (const m of await memberships(options)) if (m.teamId === teamId && m.as === "leader") {
    const known = byEmail.get(m.email);
    if (known) known.termIds.push(m.termId); else byEmail.set(m.email, { ...m, termIds: [m.termId] });
  }
  return [...byEmail.values()];
}

/** The signed-in person's email, or off to sign in and back again. */
export const requireEmail = cache(async (returnTo = "/clubs") => {
  const email = (await auth())?.user?.email?.trim().toLowerCase();
  if (!email) redirect(`/signin?callbackUrl=${encodeURIComponent(returnTo)}`);
  return email;
});

export type ClubSession = { email: string; club: Club; as: "leader" | "advisor" | "staff"; canEdit: boolean; staff: boolean };
/** For pages. Someone else's club looks the same as one that doesn't exist. */
export const requireClub = cache(async (teamId: string): Promise<ClubSession> => {
  const session = await clubSession(teamId, false);
  if (!session) notFound();
  return session;
});
/** Someone asked to change a club that isn't theirs. */
export class NotAllowed extends Error {}
/** For anything that saves. Reads access straight from Airtable, so a removed leader is stopped at once. */
export async function requireClubEditor(teamId: string): Promise<ClubSession> {
  const session = await clubSession(teamId, true);
  if (!session?.canEdit) throw new NotAllowed("You don't have permission to edit this club.");
  return session;
}
/** For the one thing an advisor can decide. Staff can record it for them. */
export async function requireClubAdvisor(teamId: string): Promise<ClubSession> {
  const session = await clubSession(teamId, true);
  if (!session || session.as === "leader") throw new Error("Only the club's advisor can respond to this.");
  return session;
}
async function clubSession(teamId: string, fresh: boolean): Promise<ClubSession | null> {
  const email = await requireEmail(`/clubs/${teamId}`);
  const [mine, staff, club] = await Promise.all([clubsOf(email, { fresh }), isStaff(email, { recent: !fresh }), getClub(teamId)]);
  const as = mine.get(teamId) ?? (staff ? "staff" as const : null);
  return club && as ? { email, club, as, staff, canEdit: as === "leader" || staff } : null;
}

/** For pages. Load the page's data at the same time as this, since nothing shows until both are back. */
export const staffPage = cache(async () => {
  const email = await requireEmail("/admin/clubs");
  if (!(await isStaff(email, { recent: true }))) notFound();
  return email;
});
/** For anything that saves. */
export const requireStaff = cache(async () => {
  const email = await requireEmail("/admin/clubs");
  if (!(await isStaff(email))) notFound();
  return email;
});
