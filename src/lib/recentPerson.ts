import { getPersonByEmailDirect, getPersonById, type Person } from "@/lib/airtable/people";

const FIVE_MINUTES = 5 * 60 * 1000;
const recent = new Map<string, { at: number; person: Promise<Person | null> }>();

/** Someone's People record, at most five minutes old. Pages that load together share one lookup. */
export function recentPerson(email: string, { fresh = false } = {}): Promise<Person | null> {
  const key = email.trim().toLowerCase();
  const known = recent.get(key);
  if (!fresh && known && Date.now() - known.at < FIVE_MINUTES) return known.person;
  const person = getPersonByEmailDirect(key);
  const entry = { at: Date.now(), person };
  recent.set(key, entry);
  // Never remember a failed lookup.
  person.catch(() => { if (recent.get(key) === entry) recent.delete(key); });
  return person;
}

const names = new Map<string, { at: number; name: Promise<string> }>();

/** Names for a few People records, by ID. Only a handful of directors are ever assigned work, so each is looked up once in a while. */
export async function peopleNames(ids: string[]): Promise<Record<string, string>> {
  return Object.fromEntries(await Promise.all([...new Set(ids)].map(async (id) => {
    let known = names.get(id);
    if (!known || Date.now() - known.at > FIVE_MINUTES) {
      // If the lookup fails, the list still loads and says so, and the next visit tries again.
      const name = getPersonById(id).then((p) => [p?.fields["First Name"], p?.fields["Last Name"]].map((x) => x?.trim()).filter(Boolean).join(" ") || p?.fields.Email || "").catch(() => "").then((found) => { if (!found) names.delete(id); return found || "Unknown director"; });
      names.set(id, known = { at: Date.now(), name });
    }
    return [id, await known.name] as const;
  })));
}
