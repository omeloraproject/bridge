import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { authConfig, ROLE_CHECK_EVERY } from "@/auth.config";
import { prisma } from "@/lib/prisma";
import { getPersonByEmailDirect } from "@/lib/airtable";
import { volunteerAccountOf } from "@/lib/linked-accounts";
import { sendMail } from "@/lib/mail";
import { finishRegistration, volunteers } from "@/lib/opportunities/register";
import { recentPerson } from "@/lib/recentPerson";
import { isLeaderRole } from "@/lib/roles";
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
const clubsOn = () => process.env.CLUBS_ENABLED === "1";

/** What the session remembers about someone. */
async function claimsFor(email: string) {
  const key = email.toLowerCase(), on = clubsOn();
  const [person, own, business, staff] = await Promise.all([getPersonByEmailDirect(email), on ? clubsOf(key) : null, on && hasClubBusiness(key), on && isStaff(key)]);
  // Club leaders without a volunteer profile still have a name, from their club's records.
  const asLeader = person || !on ? "" : (await memberships()).find((m) => m.email === key)?.name
    // Someone who just registered isn't in those records yet.
    ?? (await prisma.clubRegistration.findFirst({ where: { email: key }, orderBy: { createdAt: "desc" }, select: { name: true } }))?.name ?? "";
  const volunteer = !!person && (await volunteers(person, key)), roles = [...(own?.values() ?? [])];
  return {
    email, firstName: person?.fields["First Name"]?.trim() || asLeader.split(" ")[0] || "", lastName: person?.fields["Last Name"]?.trim() || asLeader.split(" ").slice(1).join(" "),
    personId: volunteer ? person.id : "", role: volunteer ? person.role : null,
    clubs: business, advises: roles.length > 0 && roles.every((as) => as === "advisor"), staff, checkedAt: Date.now(),
  };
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
          to: identifier, subject: `${code} is your ${BRAND.name} sign-in code`, heading: "Your login code",
          body: [`Use this code to sign in to ${BRAND.name}:`], code,
          footer: "This code is valid for one hour. If you didn't request it, you can safely ignore this email. Please don't share your code with anyone.",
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

      // Someone who just registered from an opportunity is added now that the email is proven.
      const person = (await finishRegistration(address)) ?? (await getPersonByEmailDirect(address));
      if (person || (clubsOn() && (await hasClubBusiness(address.toLowerCase())))) return true;
      return "/auth/no-profile";
    },

    async jwt({ token, user, trigger, session }) {
      const own = (user?.email ?? token.email)?.toString().trim();
      // Fill in who this is when they sign in.
      if (own && (user?.email || trigger === "signIn")) return Object.assign(token, await claimsFor(own), { viewingFrom: null });
      // A director opening their own volunteer account, or coming back. The pair is checked again each time.
      if (trigger === "update" && own) {
        const view = (session as { view?: unknown } | null)?.view;
        if (view === "volunteer" && !token.viewingFrom && isLeaderRole(token.role)) {
          const other = volunteerAccountOf(own), claims = other ? await claimsFor(other) : null;
          if (claims?.personId) return Object.assign(token, claims, { viewingFrom: own });
        }
        if (view === "director" && token.viewingFrom && volunteerAccountOf(token.viewingFrom) === own.toLowerCase()) return Object.assign(token, await claimsFor(token.viewingFrom), { viewingFrom: null });
      }
      // Sign-ins last for months, so look again each day for a new role. Pages that matter also check for themselves.
      if (own && Date.now() - Number(token.checkedAt ?? 0) > ROLE_CHECK_EVERY) {
        try {
          const person = await recentPerson(own), volunteer = !!person && (await volunteers(person, own));
          Object.assign(token, { personId: volunteer ? person.id : "", role: volunteer ? person.role : null, checkedAt: Date.now() });
        } catch (error) {
          // Airtable being down shouldn't sign anyone out. Try again next time.
          console.error("[auth] couldn't check the role:", error instanceof Error ? error.message : error);
        }
      }
      return token;
    },
  },
});
