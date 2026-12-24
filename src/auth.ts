import NextAuth from "next-auth";
import type { JWT } from "@auth/core/jwt";
import Resend from "next-auth/providers/resend";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";
import { getPersonByEmailDirect } from "@/lib/airtable";
import { isVolunteer } from "@/lib/airtable/people";
import { sendMail } from "@/lib/mail";
import { canSendCode, newCode, withCodes } from "@/lib/sign-in-code";
import { clubsOf, memberships } from "@/lib/clubs/access";
import { isLeaderRole } from "@/lib/roles";
import { accessOf } from "@/lib/team/access";
import { BRAND } from "@omelora/sunrise/brand";

/** Has this person asked to bring a club in, or been invited to lead one? They get in to see where that stands. */
async function hasClubBusiness(email: string) {
  const [registration, invite] = await Promise.all([
    prisma.clubRegistration.findFirst({ where: { email }, select: { id: true } }),
    prisma.clubInvite.findFirst({ where: { email }, select: { id: true } }),
  ]);
  return !!registration || !!invite || (await clubsOf(email, { fresh: true })).size > 0;
}
const clubsOn = () => process.env.CLUBS_ENABLED === "1";

const MENU_AGE = 5 * 60_000;
/** What the menus show. If the lookup fails, keep what we had: the pages check for themselves either way. */
async function refreshTeam(token: JWT) {
  try {
    const access = await accessOf(token.email!);
    token.permissions = access.permissions.filter((p) => p !== "fundraising" || clubsOn()); token.staff = token.permissions.includes("fundraising");
    if (token.personId) token.role = access.role;
    token.checkedAt = Date.now();
  } catch (error) { console.error("[auth] couldn't look up departments", error); token.permissions ??= []; }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: withCodes(PrismaAdapter(prisma)),
  providers: [
    Resend({
      // Keep provider id as "email" so client can call signIn("email", …)
      id: "email",
      name: "Email",
      apiKey: process.env.RESEND_API_KEY,
      from: `${BRAND.name} <team@omelora.org>`,
      maxAge: 60 * 60,
      generateVerificationToken: newCode,
      /** The email has a code and no link, so it can't be used up by scanners or signed in on the wrong device. */
      async sendVerificationRequest({ identifier, token }) {
        const code = `${token.slice(0, 3)}-${token.slice(3)}`;
        await sendMail({
          // Gmail and phones look for wording like this when they offer to copy or fill in a code.
          to: identifier, subject: `${code} is your ${BRAND.name} login code`, heading: "Your login code",
          body: [`Here's the code to sign in to ${BRAND.name}:`], code,
          footer: "It works for one hour. If you didn't ask for it, you can ignore this email. Never share this code.",
        });
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,

    /**
     * After the code checks out: require a People row.
     * Returning a path blocks the session and redirects there.
     * When the user is only requesting the email (verificationRequest), always allow.
     */
    async signIn({ user, email }) {
      // Allow sending a code to any address; check who they are once the code is entered.
      if (email?.verificationRequest) {
        return !!user.email && canSendCode(user.email);
      }

      const address = user.email?.trim();
      if (!address) return false;

      const person = await getPersonByEmailDirect(address);
      if (person || (clubsOn() && (await hasClubBusiness(address.toLowerCase())))) return true;
      return "/auth/no-profile";
    },

    async jwt({ token, user, trigger }) {
      // Populate Bridge profile fields on initial sign-in
      if (user?.email || (trigger === "signIn" && token.email)) {
        const email = (user?.email ?? token.email)?.toString().trim();
        if (email) {
          const person = await getPersonByEmailDirect(email);
          token.email = email;
          // Club leaders without a volunteer profile still have a name, from their club's records.
          const asLeader = person || !clubsOn() ? "" : (await memberships()).find((m) => m.email === email.toLowerCase())?.name
            // Someone who just registered isn't in those records yet.
            ?? (await prisma.clubRegistration.findFirst({ where: { email: email.toLowerCase() }, orderBy: { createdAt: "desc" }, select: { name: true } }))?.name ?? "";
          token.firstName = person?.fields["First Name"]?.trim() || asLeader.split(" ")[0] || "";
          token.lastName = person?.fields["Last Name"]?.trim() || asLeader.split(" ").slice(1).join(" ");
          const volunteer = !!person && isVolunteer(person);
          token.personId = volunteer ? person.id : "";
          token.role = volunteer ? person.role : null;
          token.clubs = clubsOn() && (await hasClubBusiness(email.toLowerCase()));
          const roles = clubsOn() ? [...(await clubsOf(email.toLowerCase())).values()] : [];
          token.advises = roles.length > 0 && roles.every((as) => as === "advisor");
          await refreshTeam(token);
        }
      } else if (token.email && Date.now() - (token.checkedAt ?? 0) > MENU_AGE) {
        // Volunteers and club leaders skip the Airtable lookup unless someone gave them a department.
        const known = !!token.permissions?.length || isLeaderRole(token.role) || token.staff || !!(await prisma.teamAccess.findUnique({ where: { email: token.email.toLowerCase() }, select: { email: true } }).catch(() => null));
        if (known) await refreshTeam(token); else token.checkedAt = Date.now();
      }
      return token;
    },
  },
});
