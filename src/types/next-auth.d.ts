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
      /** Only an advisor, in every club they belong to. */
      advises: boolean;
      /** Has a volunteer account of their own to look at. */
      hasVolunteerView: boolean;
      /** The director account this person is looking from, while they look at their volunteer account. */
      viewingFrom: string | null;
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
    advises?: boolean;
    /** When the role was last looked up, in milliseconds. */
    checkedAt?: number;
    viewingFrom?: string | null;
  }
}
