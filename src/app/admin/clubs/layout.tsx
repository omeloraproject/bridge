import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { AppShell } from "@/components/AppShell";
import { KnownSession } from "@/components/KnownSession";
import { staffPage } from "@/lib/clubs/access";

export const metadata = { title: "All clubs" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (process.env.CLUBS_ENABLED !== "1") notFound();
  const [session] = await Promise.all([auth(), staffPage()]);
  return (
    <KnownSession session={session}><AppShell>
      <nav aria-label="Clubs admin" className="mx-auto flex max-w-5xl gap-6 overflow-x-auto px-5 pt-6 text-base font-medium sm:px-10">
        {[["/admin/clubs", "To do"], ["/admin/clubs/events", "Events"], ["/admin/clubs/track", "Track clubs"], ["/admin/clubs/projects", "Projects"], ["/admin/clubs/links", "Send links"], ["/admin/clubs/numbers", "Money and results"], ["/admin/clubs/catalog", "Fundraiser ideas"]].map(([href, label]) => <Link key={href} href={href} className="whitespace-nowrap text-link">{label}</Link>)}
      </nav>
      {children}
    </AppShell></KnownSession>
  );
}
