"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@omelora/sunrise";

/** In the order the work happens. `also` are pages that belong to the same tab. */
const TABS = [
  { href: "/admin/clubs", label: "To do" },
  { href: "/admin/clubs/events", label: "Fundraisers", also: ["/admin/clubs/fundraisers", "/admin/clubs/catalog"] },
  { href: "/admin/clubs/links", label: "Invite" },
  { href: "/admin/clubs/chats", label: "Chats" },
  { href: "/admin/clubs/track", label: "Clubs" },
  { href: "/admin/clubs/projects", label: "Results", also: ["/admin/clubs/numbers"] },
];

export function FundraisingNav() {
  const pathname = usePathname(), here = useRef<HTMLAnchorElement>(null);
  const under = (path: string) => pathname === path || (path !== "/admin/clubs" && pathname.startsWith(`${path}/`));
  // On a phone the last tabs start off screen.
  useEffect(() => { void here.current?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [pathname]);
  return (
    <nav aria-label="Fundraising" className="border-b border-border">
      <div className="mx-auto flex max-w-5xl gap-5 overflow-x-auto px-5 pt-3 text-base font-medium sm:gap-7 sm:px-10">
        {TABS.map((t) => { const active = under(t.href) || !!t.also?.some(under); return <Link key={t.href} ref={active ? here : undefined} prefetch href={t.href} aria-current={active ? "page" : undefined} className={cn("scroll-mx-5 whitespace-nowrap border-b-2 py-3 transition-colors", active ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{t.label}</Link>; })}
      </div>
    </nav>
  );
}
