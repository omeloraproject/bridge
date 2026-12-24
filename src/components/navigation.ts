import {
  CalendarDays,
  CircleCheck,
  ClipboardList,
  Clock,
  ExternalLink,
  FolderKanban,
  Home,
  KeyRound,
  LayoutDashboard,
  Mail,
  Megaphone,
  HeartHandshake,
  Palette,
  PlusCircle,
  School,
  Sun,
  Target,
  UserCog,
  Users,
  Zap,
} from "lucide-react";
import type { NavigationItem } from "@omelora/sunrise";
import { DEPARTMENTS, DEPARTMENT_HOME, departmentAt, PERMISSION_INFO, type Department } from "@/lib/team/permissions";

export const LOGO_URL =
  "https://images.fillout.com/orgid-737092/flowpublicid-uti4bix9xv/widgetid-default/uLyhUKhp6oTaSjVFoLd2M8/LOGO.png";

export const volunteerNav: NavigationItem[] = [
  { label: "Home", icon: Home, path: "/dashboard", aliases: ["/home"] },
  { label: "My Activities", icon: Zap, path: "/activities" },
  { label: "Hours", icon: ClipboardList, path: "/summary" },
  { label: "My Profile", icon: UserCog, path: "/profile" },
];
/** For people who lead or advise a club. */
export const yourClubsNav: NavigationItem[] = [{ label: "My club", icon: School, path: "/clubs", exact: true }];
export const staffNav: NavigationItem[] = [{ label: "All clubs", icon: HeartHandshake, path: "/admin/clubs" }];
export const clubNav = (teamId: string, advisor = false): NavigationItem[] => [
  { label: "Overview", icon: Home, path: `/clubs/${teamId}`, exact: true },
  // Picking a fundraiser is for leaders.
  ...(advisor ? [] : [{ label: "Fundraise", icon: PlusCircle, path: `/clubs/${teamId}/fundraisers/new` }]),
  { label: "Projects", icon: Target, path: `/clubs/${teamId}/projects` },
  { label: "Leaders", icon: Users, path: `/clubs/${teamId}/people` },
];

const GIVING_SITE: NavigationItem = { label: "Giving site", icon: ExternalLink, path: "https://fundraise.omelora.org" };
type Who = { permissions: string[]; executive: boolean };
const DEPARTMENT_NAV: Record<Department, (who: Who) => NavigationItem[]> = {
  overview: ({ executive }) => [{ label: "Overview", icon: LayoutDashboard, path: "/team", exact: true }, ...(executive ? [{ label: "Who sees what", icon: KeyRound, path: "/team/access" }] : [])],
  marketing: () => [{ label: "Studio", icon: Palette, path: "/marketing/studio" }, { label: "Planner", icon: CalendarDays, path: "/marketing/planner" }],
  volunteers: ({ permissions }) => {
    const manage = permissions.includes("volunteers.manage");
    return [
      { label: "Home", icon: Home, path: "/dashboard", aliases: ["/home"] },
      { label: "Review Applications", icon: CircleCheck, path: "/review-applications" },
      { label: "Review Hours", icon: Clock, path: "/review-hours" },
      ...(manage ? [{ label: "Review Activities", icon: Zap, path: "/review-activities" }, { label: "Create Activity", icon: PlusCircle, path: "/create-activity" }, { label: "Volunteers", icon: Users, path: "/volunteers" }] : []),
      { label: "Volunteer Roundup", icon: Mail, path: "/roundup" },
      ...(permissions.includes("fundraising") ? [] : [GIVING_SITE]),
    ];
  },
  fundraising: () => [...staffNav, GIVING_SITE],
  projects: () => [{ label: "Projects", icon: FolderKanban, path: "/team/projects" }],
};
const DEPARTMENT_ICON: Record<Department, NavigationItem["icon"]> = { overview: LayoutDashboard, marketing: Megaphone, volunteers: Users, fundraising: HeartHandshake, projects: FolderKanban };

export type Workspace = { id: string; name: string; icon: NavigationItem["icon"]; path: string; team: boolean; nav: NavigationItem[] };
type Person = Who & { personId: string; clubs: boolean };
/** Everywhere this person can go. Their own volunteering and clubs stay separate from the team side. */
export function workspacesFor(who: Person): Workspace[] {
  const directs = who.permissions.includes("volunteers");
  return [
    ...DEPARTMENTS.filter((d) => who.permissions.includes(d)).map((d) => ({ id: d, name: PERMISSION_INFO[d].name, icon: DEPARTMENT_ICON[d], path: DEPARTMENT_HOME[d], team: true, nav: DEPARTMENT_NAV[d](who) })),
    // Someone in the Volunteers department has that as their /dashboard, so their own pages start at activities.
    ...(who.personId ? [{ id: "you", name: "My work", icon: Sun, path: directs ? "/activities" : "/dashboard", team: false, nav: directs ? volunteerNav.slice(1) : volunteerNav }] : []),
    ...(who.clubs ? [{ id: "clubs", name: "My club", icon: School, path: "/clubs", team: false, nav: yourClubsNav }] : []),
  ];
}
/** Which of someone's workspaces a page is in. */
export function workspaceAt(path: string, all: Workspace[]): Workspace | undefined {
  const department = departmentAt(path), has = (id: string | null) => all.find((w) => w.id === id);
  if (path.startsWith("/clubs")) return has("clubs") ?? has("fundraising");
  return has(department) ?? has("you") ?? all[0];
}
