import type { NextAuthConfig } from "next-auth";
import { volunteerAccountOf } from "@/lib/linked-accounts";
import { isLeaderRole } from "@/lib/roles";

/** How often a signed-in person's role is looked up again, and their cookie renewed. */
export const ROLE_CHECK_EVERY = 24 * 60 * 60 * 1000;

/** Pages people may return to after signing in. */
const RETURN_TO = ["/start", "/signin", "/clubs", "/welcome", "/invite", "/join", "/admin/clubs", "/activities", "/register", "/review-resources"];
/** No account needed. */
const PUBLIC = [
  "/signin", "/auth", "/api/auth", "/join", "/invite", "/api/clubs/search",
  // New volunteers, and a parent or guardian with a private link.
  "/register", "/permission",
  // These check the raw body's Monsoon signature themselves.
  "/api/hours/external", "/api/contributions/external",
  // Checks its own secret.
  "/api/cron",
];
/** Open to club leaders who aren't volunteers. */
const CLUB_PAGES = ["/clubs", "/welcome", "/admin/clubs", "/api/clubs"];

/**
 * Edge-safe Auth.js config (no Prisma / Resend / Node-only imports).
 * Used by middleware. Full config with adapter + Email provider lives in auth.ts.
 */
export const authConfig = {
  providers: [],
  pages: {
    signIn: "/signin",
    error: "/signin",
  },
  session: {
    strategy: "jwt",
    maxAge: 180 * 24 * 60 * 60, // 180 days, starting over each day they visit
  },
  callbacks: {
    /**
     * Where people land after sign-in: the page they were headed to if it's one of ours, else their home.
     */
    redirect({ url, baseUrl }) {
      try {
        const target = new URL(url, baseUrl);
        if (target.origin === baseUrl && RETURN_TO.some((path) => target.pathname === path || target.pathname.startsWith(path + "/"))) {
          return target.toString();
        }
      } catch {}
      return `${baseUrl}/dashboard`;
    },
    /** The session carries what the menus need. Pages and actions check access for themselves. */
    session({ session, token }) {
      const text = (v: unknown) => (typeof v === "string" ? v : "");
      const { user } = session;
      if (!user) return session;
      user.email = text(token.email) || user.email;
      user.firstName = text(token.firstName);
      user.lastName = text(token.lastName);
      user.role = text(token.role) || null;
      user.personId = text(token.personId);
      user.clubs = token.clubs === true;
      user.advises = token.advises === true;
      user.staff = token.staff === true;
      user.viewingFrom = text(token.viewingFrom) || null;
      user.hasVolunteerView = !user.viewingFrom && isLeaderRole(user.role) && !!volunteerAccountOf(user.email);
      user.name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.name;
      return session;
    },
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const under = (paths: string[]) => paths.some((path) => pathname === path || pathname.startsWith(path + "/"));
      if (pathname === "/" || under(PUBLIC)) return true;
      if (!auth?.user) return false;
      // Someone who leads a club but never applied to volunteer only gets the club side.
      if (!auth.user.personId && !under(CLUB_PAGES) && !under(["/start"])) {
        return pathname.startsWith("/api/")
          ? Response.json({ error: "Forbidden" }, { status: 403 })
          : Response.redirect(new URL("/clubs", request.nextUrl));
      }
      return true;
    },
  },
  trustHost: true,
} satisfies NextAuthConfig;
