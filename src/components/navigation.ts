import {
  CircleCheck,
  ClipboardList,
  Clock,
  ExternalLink,
  Home,
  Mail,
  PlusCircle,
  UserCog,
  Users,
  Zap,
} from "lucide-react";
import type { NavigationItem } from "@omelora/sunrise";

export const LOGO_URL =
  "https://images.fillout.com/orgid-737092/flowpublicid-uti4bix9xv/widgetid-default/uLyhUKhp6oTaSjVFoLd2M8/LOGO.png";

export const volunteerNav: NavigationItem[] = [
  { label: "Home", icon: Home, path: "/dashboard", aliases: ["/home"] },
  { label: "My Activities", icon: Zap, path: "/activities" },
  { label: "Hours", icon: ClipboardList, path: "/summary" },
  { label: "My Profile", icon: UserCog, path: "/profile" },
];

export const leaderNav: NavigationItem[] = [
  { label: "Home", icon: Home, path: "/dashboard", aliases: ["/home"] },
  { label: "Review Applications", icon: CircleCheck, path: "/review-applications" },
  { label: "Review Hours", icon: Clock, path: "/review-hours" },
  { label: "Review Activities", icon: Zap, path: "/review-activities" },
  { label: "Create Activity", icon: PlusCircle, path: "/create-activity" },
  { label: "Volunteers", icon: Users, path: "/volunteers" },
  { label: "Fundraising", icon: ExternalLink, path: "https://fundraise.omelora.org" },
  { label: "Volunteer Roundup", icon: Mail, path: "/roundup" },
  { label: "My Profile", icon: UserCog, path: "/profile" },
];
