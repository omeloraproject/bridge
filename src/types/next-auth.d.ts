import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      email?: string | null;
      name?: string | null;
      image?: string | null;
      firstName: string;
      lastName: string;
      /** Airtable Latest Role (e.g. "Volunteer", "Executive Director") */
      role: string | null;
      /** Airtable People record id */
      personId: string;
      /** Leads, advises, or is signing up a club */
      clubs: boolean;
      /** Reviews clubs and fundraisers */
      staff: boolean;
      /** What they may open on the team side. For menus only: every page checks again. */
      permissions: string[];
      /** Only an advisor, in every club they belong to. */
      advises: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    firstName?: string;
    lastName?: string;
    role?: string | null;
    personId?: string;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    firstName?: string;
    lastName?: string;
    role?: string | null;
    personId?: string;
    clubs?: boolean;
    staff?: boolean;
    permissions?: string[];
    /** When permissions were last looked up. */
    checkedAt?: number;
    advises?: boolean;
  }
}
