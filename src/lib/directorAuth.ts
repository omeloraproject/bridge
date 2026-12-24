import { getPersonByEmailDirect } from "@/lib/airtable/people";
import { allowed } from "@/lib/team/guard";

/** For everyone's records and for creating activities. */
export async function requireAdminDirector() {
  const email = await allowed("volunteers.manage"), person = email ? await getPersonByEmailDirect(email) : null;
  return person && { personId: person.id, role: person.role, person };
}
