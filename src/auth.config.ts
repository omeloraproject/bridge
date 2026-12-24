import type { NextAuthConfig } from "next-auth";
import { firstHome, TEAM_PATHS } from "@/lib/team/permissions";

/** Pages people may return to after signing in. */
const RETURN_TO = ["/team", "/start", "/signin", "/clubs", "/welcome", "/invite", "/join", "/admin/clubs", "/marketing"];
/** No account needed. */
const PUBLIC = [
  "/signin", "/auth", "/api/auth", "/join", "/invite", "/api/clubs/search",
  // These check the raw body's Monsoon signature themselves.
  "/api/hours/external", "/api/contributions/external",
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
    maxAge: 30 * 24 * 60 * 60, // 30 days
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
      user.permissions = Array.isArray(token.permissions) ? token.permissions : [];
      user.name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.name;
      return session;
    },
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const under = (paths: string[]) => paths.some((path) => pathname === path || pathname.startsWith(path + "/"));
      if (pathname === "/" || under(PUBLIC)) return true;
      if (!auth?.user) return false;
      // Someone who leads a club but never applied to volunteer only gets the club side, plus any department they're in.
      const team = auth.user.permissions ?? [];
      if (!auth.user.personId && !under(CLUB_PAGES) && !(team.length && under(TEAM_PATHS))) {
        return pathname.startsWith("/api/")
          ? Response.json({ error: "Forbidden" }, { status: 403 })
          : Response.redirect(new URL((!auth.user.clubs && firstHome(team)) || "/clubs", request.nextUrl));
      }
      return true;
    },
  },
  trustHost: true,
} satisfies NextAuthConfig;
