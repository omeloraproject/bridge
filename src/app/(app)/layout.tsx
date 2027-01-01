import { auth } from "@/auth";
import { AppShell } from "@/components/AppShell";
import { KnownSession } from "@/components/KnownSession";

/** One menu around every signed-in page. It stays put while the page inside it changes, and arrives with the right name and links. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return <KnownSession session={await auth()}><AppShell>{children}</AppShell></KnownSession>;
}
