"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { AppShell as SunriseShell } from "@omelora/sunrise";
import { LOGO_URL, leaderNav, volunteerNav } from "@/components/navigation";
import { isLeaderRole } from "@/lib/roles";

/** Sunrise's app shell, filled in with Bridge's pages and the signed-in person. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { firstName, lastName, email, role } = session?.user ?? {};
  const isLeader = isLeaderRole(role);

  return (
    <SunriseShell
      appName="Bridge"
      subtitle={isLeader ? "Directors Portal" : "Volunteer Portal"}
      logoUrl={LOGO_URL}
      pathname={pathname}
      navItems={isLeader ? leaderNav : volunteerNav}
      link={Link}
      displayName={[firstName, lastName].filter(Boolean).join(" ") || "Member"}
      email={email ?? ""}
      initials={`${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase() || "?"}
      onSignOut={() => void signOut({ callbackUrl: "/signin" })}
    >
      {children}
    </SunriseShell>
  );
}
