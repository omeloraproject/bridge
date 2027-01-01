import type { NextFetchEvent, NextRequest } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

const gate = NextAuth(authConfig).auth as unknown as (request: NextRequest, event: NextFetchEvent) => Promise<Response | undefined>;

/** Decides who gets in. It never saves the session cookie, which would undo a sign-in or a change of view that finished in the meantime. */
export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  const response = await gate(request, event);
  response?.headers.delete("set-cookie");
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all paths except static assets, and sign-in itself: both would set the session cookie,
     * and the copy from here would undo the daily role check in auth.ts.
     * Public vs protected is decided in authConfig.callbacks.authorized.
     */
    "/((?!api/auth/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
