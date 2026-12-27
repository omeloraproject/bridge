import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";
import { getPersonByEmailDirect } from "@/lib/airtable";
import { isVolunteer } from "@/lib/airtable/people";
import { sendMail } from "@/lib/mail";
import { recentPerson } from "@/lib/recentPerson";
import { canSendCode, newCode, withCodes } from "@/lib/sign-in-code";
import { clubsOf, isStaff, memberships } from "@/lib/clubs/access";
import { BRAND } from "@omelora/sunrise/brand";

/** Has this person asked to bring a club in, or been invited to lead one? They get in to see where that stands. */
async function hasClubBusiness(email: string) {
  const [registration, invite] = await Promise.all([
    prisma.clubRegistration.findFirst({ where: { email }, select: { id: true } }),
    prisma.clubInvite.findFirst({ where: { email }, select: { id: true } }),
  ]);
  return !!registration || !!invite || (await clubsOf(email, { fresh: true })).size > 0;
}
const DAY = 24 * 60 * 60 * 1000;
const clubsOn = () => process.env.CLUBS_ENABLED === "1";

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
          token.staff = clubsOn() && (await isStaff(email.toLowerCase()));
          token.checkedAt = Date.now();
        }
      } else if (token.email && Date.now() - Number(token.checkedAt ?? 0) > DAY) {
        // Sign-ins last for months, so look again each day for a new role. Pages that matter also check for themselves.
        try {
          const person = await recentPerson(token.email);
          const volunteer = !!person && isVolunteer(person);
          token.personId = volunteer ? person.id : "";
          token.role = volunteer ? person.role : null;
          token.checkedAt = Date.now();
        } catch (error) {
          // Airtable being down shouldn't sign anyone out. Try again next time.
          console.error("[auth] couldn't check the role:", error instanceof Error ? error.message : error);
        }
      }
      return token;
    },
  },
});
