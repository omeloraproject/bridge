import { auth } from "@/auth";
import { getPersonById } from "@/lib/airtable/people";
import { recentPerson } from "@/lib/recentPerson";
import type { ReviewerIdentity } from "@/lib/reviewAssignee";
import { isAdminDirectorRole, isExecutiveDirector, isLeaderRole } from "@/lib/roles";

export { isAdminDirectorRole };

/** For anything that saves. Asks Airtable every time. */
export async function requireAdminDirector() {
  const session = await auth();
  const personId = session?.user?.personId || "";
  if (!personId) return null;
  const person = await getPersonById(personId);
  return person && isAdminDirectorRole(person.role)
    ? { personId, role: person.role, person }
    : null;
}

/**
 * The signed-in director, or null. Goes by their role in Airtable, not the one saved when they
 * signed in, so someone who stops being a director loses access. Pages may go by a role up to
 * five minutes old. Pass `fresh` before saving a decision.
 */
export async function currentDirector({ fresh = false, admin = false } = {}): Promise<ReviewerIdentity | null> {
  const email = (await auth())?.user?.email?.trim();
  if (!email) return null;
  const person = await recentPerson(email, { fresh });
  if (!person || !(admin ? isAdminDirectorRole : isLeaderRole)(person.role)) return null;
  return { email, personId: person.id, seesAll: isExecutiveDirector(person.role) };
}
