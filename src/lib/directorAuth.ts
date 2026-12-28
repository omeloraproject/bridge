import { auth } from "@/auth";
import { getPersonById } from "@/lib/airtable/people";
import { isAdminDirectorRole } from "@/lib/roles";

export { isAdminDirectorRole };

const checked = new Map<string, { director: NonNullable<Awaited<ReturnType<typeof ask>>>; at: number }>();
/** Checked against Airtable, not the saved session. `recent` is for opening a page: it can use a yes from the last minute. */
export async function requireAdminDirector({ recent = false } = {}) {
  const session = await auth();
  const personId = session?.user?.personId || "";
  if (!personId) return null;
  const last = checked.get(personId);
  if (recent && last && Date.now() - last.at < 60_000) return last.director;
  const director = await ask(personId);
  if (director) checked.set(personId, { director, at: Date.now() }); else checked.delete(personId);
  return director;
}
async function ask(personId: string) {
  const person = await getPersonById(personId);
  return person && isAdminDirectorRole(person.role)
    ? { personId, role: person.role, person }
    : null;
}
