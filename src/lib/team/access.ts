import "server-only";
import { cache } from "react";
import { getPersonByEmailDirect } from "@/lib/airtable/people";
import { prisma } from "@/lib/prisma";
import { EXECUTIVE, permissionsFor, type Permission } from "./permissions";

export type Access = { role: string | null; executive: boolean; permissions: Permission[]; has: (p: Permission) => boolean };
const listed = (email: string) => (process.env.CLUB_ADMIN_EMAILS || "").split(",").some((s) => s.trim().toLowerCase() === email);

/** Read from Airtable and the database on each request, never from the saved session, so removing access works at once. */
export const accessOf = cache(async (address: string): Promise<Access> => {
  const email = address.trim().toLowerCase();
  const [person, row] = await Promise.all([getPersonByEmailDirect(email), prisma.teamAccess.findUnique({ where: { email }, select: { permissions: true } })]);
  const role = person?.role ?? null, permissions = permissionsFor({ role, saved: row?.permissions, listed: listed(email) });
  return { role, executive: role === EXECUTIVE, permissions, has: (p) => permissions.includes(p) };
});
