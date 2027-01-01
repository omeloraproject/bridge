import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@omelora/sunrise";

/** One line in a list that opens in place to show the rest. It stays open while something inside it saves. */
export function OpenRow({ title, text, side, children, className, open }: { title: ReactNode; text?: ReactNode; side?: ReactNode; children: ReactNode; className?: string; /** Already open when a link leads straight to it. */ open?: boolean }) {
  return (
    <details className="group" open={open}>
      <summary className="sr-row w-full cursor-pointer list-none group-open:border-b-transparent! focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="sr-row-main"><span className="sr-row-title group-hover:underline group-hover:underline-offset-4 group-open:no-underline">{title}</span>{text ? <span className="sr-row-text">{text}</span> : null}</span>
        <span className="sr-row-side">{side}<ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></span>
      </summary>
      <div className={cn("flex flex-col gap-5 border-b border-border pb-8 pt-2 text-base", className)}>{children}</div>
    </details>
  );
}
