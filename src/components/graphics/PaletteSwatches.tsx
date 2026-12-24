"use client";
import { cn } from "@omelora/sunrise";
import type { Palette } from "@/graphics";

export function PaletteSwatches({ palettes, value, onChange }: { palettes: Palette[]; value: string; onChange: (id: string) => void }) {
  return <>{palettes.map((p) => <button key={p.id} type="button" aria-pressed={p.id === value} aria-label={p.name} title={p.name} onClick={() => onChange(p.id)} className={cn("flex h-10 w-14 overflow-hidden rounded-lg border border-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", p.id === value && "ring-2 ring-primary ring-offset-2")}>{[p.bg, p.accent, p.pop].map((c, i) => <span key={i} className={i ? "flex-1" : "flex-[2]"} style={{ background: c }} />)}</button>)}</>;
}
