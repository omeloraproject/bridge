"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { AppShell as SunriseShell } from "@omelora/sunrise";
import { SwitchView } from "@/components/SwitchView";
import { LOGO_URL, clubNav, leaderNav, staffNav, volunteerNav, yourClubsNav } from "@/components/navigation";
import { prefetchDirectorPages } from "@/lib/directorResources";
import { isAdminDirectorRole, isLeaderRole } from "@/lib/roles";

/** Sunrise's app shell, filled in with Bridge's pages and the signed-in person. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { firstName, lastName, email, role, personId, clubs, staff, advises } = session?.user ?? {};
  const isLeader = isLeaderRole(role), isAdmin = isAdminDirectorRole(role);
  // Only on the director side, and once the page being looked at has had a head start.
  const loadAhead = isLeader && !pathname.startsWith("/clubs") && !pathname.startsWith("/admin");
  useEffect(() => {
    if (!loadAhead) return;
    const timer = setTimeout(() => void prefetchDirectorPages(isAdmin), 250);
    return () => clearTimeout(timer);
  }, [loadAhead, isAdmin]);
  const teamId = pathname.match(/^\/clubs\/(rec[a-zA-Z0-9]{14})(\/|$)/)?.[1];
  // Inside a club, the menu is that club's. Outside it, whatever this person does here.
  const navItems = teamId
    ? [...clubNav(teamId, !staff && advises), ...(staff ? staffNav : [])]
    : [...(personId ? (isLeader ? leaderNav : volunteerNav) : []), ...(clubs ? yourClubsNav : []), ...(staff ? staffNav : [])];

  return (
    <SunriseShell
      appName="Bridge"
      subtitle={teamId || !personId ? "Clubs" : isLeader ? "Directors" : "Volunteers"}
      logoUrl={LOGO_URL}
      pathname={pathname}
      navItems={navItems}
      link={Link}
      displayName={[firstName, lastName].filter(Boolean).join(" ") || email?.split("@")[0] || "Member"}
      email={email ?? ""}
      initials={`${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase() || email?.[0]?.toUpperCase() || "?"}
      onSignOut={() => void signOut({ callbackUrl: "/signin" })}
    >
      {session?.user?.viewingFrom ? <div role="status" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-primary-soft px-5 py-3 text-base sm:px-10"><span>You&apos;re in your volunteer account, {email}. Anything you do here counts as that account.</span><SwitchView to="director" size="sm">Back to director</SwitchView></div> : null}
      {children}
    </SunriseShell>
  );
}
