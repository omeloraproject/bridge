import { AppShell } from "@/components/AppShell";

export const metadata = { title: "Overview" };

/** Each page here checks its own permission, because they aren't all the same one. */
export default function TeamLayout({ children }: { children: React.ReactNode }) { return <AppShell>{children}</AppShell>; }
