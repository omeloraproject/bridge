/* Who may see what on the team side of Bridge. No database here, so the menus, the guards and the tests share it. */

export const DEPARTMENTS = ["overview", "marketing", "volunteers", "fundraising", "projects"] as const;
export type Department = (typeof DEPARTMENTS)[number];
/** "volunteers.manage" is everyone's records and creating activities. "volunteers" alone is reviewing and the roundup. */
export const PERMISSIONS = [...DEPARTMENTS, "volunteers.manage"] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_INFO: Record<Permission, { name: string; about: string }> = {
  overview: { name: "Overview", about: "What's waiting in each department they can open" },
  marketing: { name: "Marketing", about: "Make, approve and plan posts, and see the photo library" },
  volunteers: { name: "Volunteers", about: "Review applications and hours, and send the roundup" },
  "volunteers.manage": { name: "Volunteer records and activities", about: "See every volunteer's hours, and create or edit activities" },
  fundraising: { name: "Fundraising", about: "Approve clubs and fundraisers, and see every club's money" },
  projects: { name: "Projects", about: "See every project and how it's going" },
};

/** This role always has everything and can't be locked out, because it's who gives access to others. */
export const EXECUTIVE = "Executive Director";
/** What a role gets until someone saves a choice for that person. Every other access is given by hand. */
const ROLE_DEFAULTS: Record<string, Permission[]> = { "Track Director": ["volunteers", "volunteers.manage"], "Chapter Director": ["volunteers"] };
export const roleDefaults = (role: string | null | undefined): Permission[] => ROLE_DEFAULTS[role ?? ""] ?? [];

const isPermission = (v: unknown): v is Permission => PERMISSIONS.includes(v as Permission);
/** Known permissions only, in order. Managing volunteers means nothing without the department itself. */
export function clean(list: readonly unknown[]): Permission[] {
  const has = new Set(list.filter(isPermission)); if (!has.has("volunteers")) has.delete("volunteers.manage");
  return PERMISSIONS.filter((p) => has.has(p));
}
/**
 * A saved choice replaces the role's usual access, even if it's nothing at all.
 * `listed` is CLUB_ADMIN_EMAILS, which has always meant fundraising.
 */
export function permissionsFor({ role, saved, listed = false }: { role: string | null | undefined; saved?: readonly string[] | null; listed?: boolean }): Permission[] {
  if (role === EXECUTIVE) return [...PERMISSIONS];
  return clean([...(saved ?? roleDefaults(role)), ...(listed ? ["fundraising"] : [])]);
}

export const DEPARTMENT_HOME: Record<Department, string> = { overview: "/team", marketing: "/marketing/studio", volunteers: "/dashboard", fundraising: "/admin/clubs", projects: "/team/projects" };
export const firstHome = (permissions: readonly string[]) => { const d = DEPARTMENTS.find((x) => permissions.includes(x)); return d ? DEPARTMENT_HOME[d] : null; };

const VOLUNTEER_PAGES = ["/dashboard", "/review-applications", "/review-hours", "/review-activities", "/roundup", "/create-activity", "/volunteers", "/insights"];
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);
/** Which department a page belongs to, for the menu. Null for someone's own pages and for clubs. */
export function departmentAt(path: string): Department | null {
  if (under(path, "/marketing")) return "marketing"; if (under(path, "/admin/clubs")) return "fundraising"; if (under(path, "/team/projects")) return "projects"; if (under(path, "/team")) return "overview";
  return VOLUNTEER_PAGES.some((p) => under(path, p)) ? "volunteers" : null;
}
/** Paths a team member without a volunteer profile may open. Each one still checks its own permission. */
export const TEAM_PATHS = ["/team", "/marketing", "/api/marketing", ...VOLUNTEER_PAGES, "/api/applications", "/api/hours", "/api/roundup", "/api/admin", "/api/activities", "/api/person-hours", "/api/pending-review-counts", "/api/refresh-applications-cache", "/api/refresh-hours-cache", "/api/refresh-activities-cache", "/api/refresh-people-cache"];
