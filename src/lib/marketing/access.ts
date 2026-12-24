import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { isStaff } from "@/lib/clubs/access";

/** The signed-in person's email if they may use Marketing, or null. Checked against the record each time, not the saved session. */
export const marketingUser = cache(async () => {
  const email = (await auth())?.user?.email?.trim().toLowerCase();
  return email && (await isStaff(email)) ? email : null;
});
/** For pages. Everyone else sees the same thing as a page that doesn't exist. */
export async function requireMarketing(returnTo = "/marketing") {
  if (!(await auth())?.user?.email) redirect(`/signin?callbackUrl=${encodeURIComponent(returnTo)}`);
  return (await marketingUser()) ?? notFound();
}
