import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { finishRegistration } from "@/lib/clubs/registration";

/**
 * Right after the code: save the registration and go to the workspace. Opening it again changes nothing.
 * A route instead of a page, because Next.js won't refresh cached data while a page is rendering.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const r = url.searchParams.get("r");
  const go = (path: string) => NextResponse.redirect(new URL(path, process.env.AUTH_URL || process.env.NEXTAUTH_URL || url.origin));
  const email = (await auth())?.user?.email?.toLowerCase();
  if (!email) return go(`/signin?callbackUrl=${encodeURIComponent(r ? `/welcome?r=${r}` : "/clubs")}`);
  try {
    const saved = r ? await finishRegistration(r, email) : null;
    return go(saved?.status === "approved" ? `/clubs/${saved.teamId}/setup` : "/clubs");
  } catch (error) {
    // The answers are safe. /clubs offers to finish.
    console.error("[clubs] couldn't finish a registration", r, error);
    return go("/clubs?retry=1");
  }
}
