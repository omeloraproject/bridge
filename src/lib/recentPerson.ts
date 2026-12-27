import { getPersonByEmailDirect, type Person } from "@/lib/airtable/people";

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
