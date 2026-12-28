"use client";
import { useState } from "react";
import { dollars, longDate, shortDate } from "@/lib/clubs/domain";
import type { MoneyDay } from "@/lib/clubs/health";

const DAY = 86_400_000, W = 640, H = 120, at = (d: string) => Date.parse(d) / DAY;
const iso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

/** Money raised so far, day by day. Point at it or use the arrow keys to read any day. */
export function MoneyChart({ money, from, to }: { money: MoneyDay[]; from: string; to: string }) {
  const [day, setDay] = useState<string | null>(null);
  const last = money[money.length - 1], a = Math.min(at(from), at(money[0].date) - 1), b = Math.max(at(to), at(last.date), a + 1), top = Math.max(...money.map((m) => m.total), 1);
  const x = (d: string) => ((at(d) - a) / (b - a)) * W, y = (cents: number) => H - 6 - (Math.max(0, cents) / top) * (H - 14);
  const path = money.reduce((p, m) => `${p} H ${x(m.date)} V ${y(m.total)}`, `M 0 ${y(0)}`) + ` H ${W}`;
  const shown = day ?? iso(b), soFar = money.filter((m) => m.date <= shown).pop()?.total ?? 0, today = money.find((m) => m.date === shown)?.cents;
  const move = (n: number) => setDay(iso(Math.min(b, Math.max(a, at(shown) + n))));
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="flex flex-wrap justify-between gap-x-4 text-base"><span className="font-medium">Money raised by date</span><span aria-live="polite" className="text-muted-foreground"><strong className="font-semibold text-foreground">{dollars(soFar)}</strong> by {longDate(shown)}{day && today ? `, ${dollars(today)} that day` : ""}</span></figcaption>
      <div role="slider" tabIndex={0} aria-label="Money raised by date" aria-valuemin={0} aria-valuemax={b - a} aria-valuenow={at(shown) - a} aria-valuetext={`${dollars(soFar)} by ${longDate(shown)}`} className="relative cursor-crosshair touch-pan-y rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setDay(iso(Math.round(a + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (b - a)))); }} onPointerLeave={() => setDay(null)} onBlur={() => setDay(null)}
        onKeyDown={(e) => { const n = { ArrowLeft: -1, ArrowRight: 1, Home: a - b, End: b - a }[e.key]; if (n) { e.preventDefault(); move(n); } }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="block h-28 w-full overflow-visible">
          <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="#c2c2c2" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <path d={`${path} V ${y(0)} H 0 Z`} fill="#0a78c8" opacity="0.1" />
          <path d={path} fill="none" stroke="#0a78c8" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {day ? <line x1={x(shown)} x2={x(shown)} y1="0" y2={H} stroke="#6b6b6b" strokeWidth="1" vectorEffect="non-scaling-stroke" /> : null}
        </svg>
        <span aria-hidden="true" className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0a78c8] ring-2 ring-background" style={{ left: `${(x(shown) / W) * 100}%`, top: `${(y(soFar) / H) * 100}%` }} />
      </div>
      <div className="flex justify-between text-sm text-muted-foreground"><span>{shortDate(iso(a))}</span><span>{shortDate(iso(b))}</span></div>
      <details><summary className="cursor-pointer text-base font-medium text-link">See every day</summary>
        <table className="mt-3 w-full text-left text-base tabular-nums"><thead><tr className="text-muted-foreground"><th className="py-1 font-normal">Day</th><th className="py-1 text-right font-normal">Raised</th><th className="py-1 text-right font-normal">Total</th></tr></thead>
          <tbody>{[...money].reverse().map((m) => <tr key={m.date} className="border-t border-border"><td className="py-2">{shortDate(m.date)}</td><td className="py-2 text-right">{dollars(m.cents)}</td><td className="py-2 text-right">{dollars(m.total)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
