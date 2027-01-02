import {
  BookOpen,
  CircleCheck,
  ClipboardList,
  Clock,
  Home,
  Library,
  HeartHandshake,
  PlusCircle,
  School,
  Target,
  UserCog,
  Users,
  Zap,
} from "lucide-react";
import { BRAND, type NavigationItem } from "@omelora/sunrise";

export const LOGO_URL =
  "https://images.fillout.com/orgid-737092/flowpublicid-uti4bix9xv/widgetid-default/uLyhUKhp6oTaSjVFoLd2M8/LOGO.png";

const volunteerNav: NavigationItem[] = [
  { label: "Home", icon: Home, path: "/dashboard", aliases: ["/home"] },
  { label: "My Activities", icon: Zap, path: "/activities" },
  { label: "Hours", icon: ClipboardList, path: "/summary" },
];

/** Staff run every club's fundraising from here. */
export const staffNav: NavigationItem[] = [{ label: "Fundraising", icon: HeartHandshake, path: "/admin/clubs" }];
const profile: NavigationItem = { label: "My Profile", icon: UserCog, path: "/profile" };

/** Home first, the profile last, and everything this person does in between. */
export const mainNav = ({ member, leader, clubs, staff }: { member: boolean; leader: boolean; clubs: boolean; staff: boolean }): NavigationItem[] => {
  const [home, ...rest] = member ? (leader ? leaderNav : volunteerNav) : [];
  return [...(home ? [home] : []), ...(staff ? staffNav : []), ...rest, ...(clubs ? yourClubsNav : []), ...(member ? [profile] : [])];
};

const leaderNav: NavigationItem[] = [
  { label: "Home", icon: Home, path: "/dashboard", aliases: ["/home"] },
  { label: "Review Applications", icon: CircleCheck, path: "/review-applications" },
  { label: "Review Hours", icon: Clock, path: "/review-hours" },
  { label: "Review Resources", icon: Library, path: "/review-resources" },
  { label: "Review Activities", icon: Zap, path: "/review-activities" },
  { label: "Create Activity", icon: PlusCircle, path: "/create-activity" },
  { label: "Volunteers", icon: Users, path: "/volunteers" },
  { label: "Handbook", icon: BookOpen, path: `${BRAND.siteUrl}/handbook` },
];

/** For people who lead or advise a club. */
const yourClubsNav: NavigationItem[] = [{ label: "My club", icon: School, path: "/clubs", exact: true }];
export const clubNav = (teamId: string, advisor = false): NavigationItem[] => [
  { label: "Home", icon: Home, path: `/clubs/${teamId}`, exact: true },
  // Picking a fundraiser is for leaders.
  ...(advisor ? [] : [{ label: "Fundraise", icon: PlusCircle, path: `/clubs/${teamId}/fundraisers/new` }]),
  { label: "Projects", icon: Target, path: `/clubs/${teamId}/projects` },
  { label: "Leaders", icon: Users, path: `/clubs/${teamId}/people` },
];
