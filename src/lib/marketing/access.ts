import "server-only";
import { allowed, requirePermission } from "@/lib/team/guard";

/** The signed-in person's email if they may use Marketing, or null. */
export const marketingUser = () => allowed("marketing");
export const requireMarketing = (returnTo = "/marketing") => requirePermission("marketing", returnTo);
