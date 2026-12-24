"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@omelora/sunrise";

const TABS = [["Studio", "/marketing/studio"], ["Planner", "/marketing/planner"]] as const;
/** Marketing's two places. */
export function Tabs() {
  const path = usePathname();
  return <nav aria-label="Marketing" className="flex gap-7 border-b border-border text-base font-medium">{TABS.map(([name, href]) => { const on = path.startsWith(href); return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cn("-mb-px border-b-2 pb-3", on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{name}</Link>; })}</nav>;
}
