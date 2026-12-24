/**
 * Roles that open the director side of Bridge, exactly as Airtable's "Latest Role" spells them.
 * This is a list on purpose. Matching words like "leader" would hand director access to a club's Team Leader.
 */
const DIRECTOR_ROLES = ["Executive Director", "Track Director", "Chapter Director"];

export function isLeaderRole(role: string | null | undefined): boolean {
  return !!role && DIRECTOR_ROLES.includes(role.trim());
}

export function isAdminDirectorRole(role: string | null | undefined): boolean {
  return role === "Executive Director" || role === "Track Director";
}
