import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

export default NextAuth(authConfig).auth;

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
