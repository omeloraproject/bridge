import Link from "next/link";
import { cn } from "@omelora/sunrise";

/** Results come two ways: each project's progress, and where the money is. */
export function ResultsNav({ here }: { here: "projects" | "money" }) {
  return <nav aria-label="Results" className="flex gap-2 text-base font-medium">{([["projects", "By project", "/admin/clubs/projects"], ["money", "Money", "/admin/clubs/numbers"]] as const).map(([key, label, href]) => <Link key={key} prefetch href={href} aria-current={key === here ? "page" : undefined} className={cn("flex min-h-10 items-center rounded-lg border px-3.5 transition-colors", key === here ? "border-input text-link" : "border-transparent hover:bg-muted")}>{label}</Link>)}</nav>;
}
