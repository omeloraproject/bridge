type Numbered = { id: string; fields: { "Application ID"?: number } };

/**
 * Which of the Volunteer Directors an application belongs to. Airtable numbers applications as they arrive, so going by
 * that number takes turns, and the answer is the same every time it's asked, even before Airtable has it saved.
 */
export function turnOf<T>(application: Numbered, directors: readonly T[]): T | null {
  if (!directors.length) return null;
  const number = application.fields["Application ID"] ?? [...application.id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return directors[number % directors.length];
}

/** The emails someone typed, separated by commas, spaces or new lines. */
export const emailsIn = (text: string) => [...new Set(text.split(/[\s,;]+/).filter(Boolean).map((email) => email.toLowerCase()))];

/** "Ana", "Ana and Ben", or "Ana, Ben and Cam". */
export const namesTogether = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
