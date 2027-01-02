import Link from "next/link";
import { cn } from "@omelora/sunrise";

const TABS = [["review", "Review", "/review-resources"], ["batches", "Batches", "/review-resources/batches"], ["impact", "Impact", "/review-resources/impact"], ["topics", "Assignments", "/review-resources/topics"]] as const;
/** The pages that take work from a submission to a library. */
export function ResourceNav({ here }: { here: (typeof TABS)[number][0] }) {
  return <nav aria-label="Resources" className="flex flex-wrap gap-x-6 gap-y-1 border-b border-border text-base font-medium">{TABS.map(([key, label, href]) => <Link key={key} href={href} aria-current={key === here ? "page" : undefined} className={cn("-mb-px flex min-h-11 items-center border-b-2", key === here ? "border-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</Link>)}</nav>;
}
