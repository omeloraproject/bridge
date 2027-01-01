import type { ReactNode } from "react";

/** Short facts side by side, with space between them. Empty ones are left out. */
export function Facts({ items }: { items: ReactNode[] }) {
  return <span className="flex flex-wrap gap-x-4 gap-y-0.5">{items.map((item, i) => (item ? <span key={i}>{item}</span> : null))}</span>;
}
