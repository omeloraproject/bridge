import Link from "next/link";
import { cn } from "@omelora/sunrise";
import { shortDate } from "@/lib/clubs/domain";
import type { PlanStep } from "@/lib/clubs/plan";

const STATE = { done: "Done", now: "Now", late: "Late", next: "" } as const;
/** "Jan 4 to 8", "Jan 28 to Feb 3" across months, or one date for a single day. */
const span = (from: string, to: string) => { const [a, b] = [shortDate(from), shortDate(to)].map((d) => d.split(",")[0]); return a === b ? a : `${a} to ${a.slice(0, 3) === b.slice(0, 3) ? b.split(" ")[1] : b}`; };
/** The plan, in order. Each step opens the page where you do it. */
export function Plan({ steps }: { steps: PlanStep[] }) {
  return <ol className="flex flex-col">{steps.map((s) => <li key={s.key} className="border-t border-border first:border-t-0">
    <Link href={s.href} className="grid gap-x-6 gap-y-1 rounded-lg py-4 text-base hover:bg-muted sm:grid-cols-[7.5rem_1fr_auto]">
      <span className="tabular-nums text-muted-foreground">{span(s.from, s.to)}</span>
      <span className="min-w-0"><strong className="font-semibold">{s.title}</strong><span className="block text-muted-foreground">{s.text}</span></span>
      <span className="text-muted-foreground sm:text-right">{STATE[s.state] ? <strong className={cn("mr-2 font-semibold", s.state === "late" ? "text-[#8f1d1d]" : s.state === "now" ? "text-link" : "text-[#0b5d3b]")}>{STATE[s.state]}</strong> : null}{s.count}</span>
    </Link></li>)}</ol>;
}
