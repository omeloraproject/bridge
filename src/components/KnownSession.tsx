"use client";
import type { ReactNode } from "react";
import type { Session } from "next-auth";
import { SessionContext, useSession, type SessionContextValue } from "next-auth/react";

/**
 * Pages drawn on the server already know who's signed in. This fills the menu and name until the browser has asked for
 * itself. It isn't a second SessionProvider on purpose: those share one store, and the outer one would never load.
 */
export function KnownSession({ session, children }: { session: Session | null; children: ReactNode }) {
  const own = useSession();
  const value = own.status === "loading" && session ? { ...own, data: session, status: "authenticated" } as SessionContextValue : own;
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
