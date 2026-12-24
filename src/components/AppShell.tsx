"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { AppShell as SunriseShell } from "@omelora/sunrise";
import { LOGO_URL, clubNav, staffNav, volunteerNav, workspaceAt, workspacesFor, yourClubsNav } from "@/components/navigation";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { EXECUTIVE } from "@/lib/team/permissions";

/** Bridge's frame, filled in with the signed-in person's pages. People with a department also get a way to switch between them. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { firstName, lastName, email, role, personId = "", clubs = false, staff, advises, permissions = [] } = session?.user ?? {};
  const teamId = pathname.match(/^\/clubs\/(rec[a-zA-Z0-9]{14})(\/|$)/)?.[1];
  // Inside a club, the menu is that club's.
  const inClub = teamId ? [...clubNav(teamId, !staff && advises), ...(staff ? staffNav : [])] : null;
  const shared = {
    pathname, logoUrl: LOGO_URL,
    displayName: [firstName, lastName].filter(Boolean).join(" ") || email?.split("@")[0] || "Member",
    email: email ?? "",
    initials: `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase() || email?.[0]?.toUpperCase() || "?",
    onSignOut: () => void signOut({ callbackUrl: "/signin" }),
  };

  if (permissions.length) {
    const workspaces = workspacesFor({ permissions, executive: role === EXECUTIVE, personId, clubs }), current = workspaceAt(pathname, workspaces);
    return <WorkspaceShell {...shared} workspaces={workspaces} current={current} title={inClub ? "Club" : current?.name ?? "Bridge"} navItems={inClub ?? current?.nav ?? []}>{children}</WorkspaceShell>;
  }
  return (
    <SunriseShell {...shared} appName="Bridge" subtitle={teamId || !personId ? "Clubs" : "Volunteers"} link={Link} navItems={inClub ?? [...(personId ? volunteerNav : []), ...(clubs ? yourClubsNav : [])]}>
      {children}
    </SunriseShell>
  );
}
