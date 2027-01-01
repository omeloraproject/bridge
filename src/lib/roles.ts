/**
 * Roles that open the director side of Bridge, exactly as Airtable spells them, most senior first.
 * This is a list on purpose. Matching words like "leader" would hand director access to a club's Team Leader.
 */
const DIRECTOR_ROLES = ["Executive Director", "Track Director", "Chapter Director"];
const TEAM_LEADER_ROLE = "Team Leader";

export function isLeaderRole(role: string | null | undefined): boolean {
  return !!role && DIRECTOR_ROLES.includes(role.trim());
}

export const isExecutiveDirector = (role: string | null | undefined) => role?.trim() === "Executive Director";

export function isAdminDirectorRole(role: string | null | undefined): boolean {
  return role === "Executive Director" || role === "Track Director";
}

/**
 * Someone's role today. `current` is every role that has started and hasn't ended, and `latest` is the one that started
 * last, even if it's over. A director role counts for as long as it's current, so a newer volunteer entry can't replace
 * it and an ended one no longer gives access.
 */
export function roleNow(latest: string | null, current: string[]): string | null {
  const director = DIRECTOR_ROLES.find((role) => current.includes(role));
  if (director) return director;
  // Leading a club says nothing about volunteering. Fall back to the least access, never to an older role.
  return latest === TEAM_LEADER_ROLE || isLeaderRole(latest) ? "Volunteer" : latest;
}

/** Who may end a role: any admin director for a volunteer, only an Executive Director for another director, and nobody for themselves. */
export function canEndRole(viewer: { personId: string; role: string | null }, entry: { personId: string; role: string; ended: boolean }): boolean {
  if (entry.ended || entry.personId === viewer.personId || entry.role === TEAM_LEADER_ROLE) return false;
  return isLeaderRole(entry.role) ? viewer.role === "Executive Director" : isAdminDirectorRole(viewer.role);
}
