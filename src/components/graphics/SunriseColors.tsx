"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@omelora/sunrise";
import { cardColors, CARDS, contrast, EASY, inksFor, paletteId, paletteParts, SUNRISE, swatch, PART_STYLES, type Background, type CardId, type Design, type PartId, type PartStyle } from "@/graphics";
import { backgroundOnly } from "./canvas";

const GROUPS = [["matte", "Matte colors"], ["vivid", "Omelora colors"], ["airy", "Pale colors"], ["deep", "Deep colors"], ["bright", "More bright colors"], ["dark", "Black and grays"], ["light", "Whites"]] as const;
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

function Dot({ hex, name, on, pick }: { hex: string; name: string; on: boolean; pick: () => void }) {
  return <button type="button" aria-pressed={on} aria-label={name} title={name} onClick={pick} style={{ background: hex }} className={cn("h-10 w-10 rounded-full border border-black/15 transition-transform hover:scale-110", ring, on && "ring-2 ring-primary ring-offset-2")} />;
}

const row = (label: string, picked: string, children: React.ReactNode) => <div role="group" aria-label={label} className="flex flex-col gap-3"><p className="text-base font-medium">{label} <span className="font-normal text-muted-foreground">{picked}</span></p>{children}</div>;
const chip = (on: boolean) => cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors", ring, on ? "border-primary bg-primary-soft text-link" : "border-input hover:bg-muted");
const all = (now: string, pick: (id: string) => void) => <div className="flex flex-wrap gap-2.5">{SUNRISE.map((c) => <Dot key={c.id} hex={c.hex} name={c.name} on={c.id === now} pick={() => pick(c.id)} />)}</div>;

/** Every Sunrise color, for the background and the words. */
export function SunriseColors({ value, onChange }: { value: string; onChange: (palette: string) => void }) {
  const now = paletteParts(value), bg = swatch(now.bg)!, inks = inksFor(now.bg), ink = inks.find((i) => i.id === now.ink) ?? inks[0];
  // A new background picks its own best words and accent. Changing one of those keeps the rest.
  const set = (o: Partial<typeof now>) => onChange(o.bg ? o.bg : paletteId({ ...now, ...o }));
  const best = [...inks].sort((a, b) => contrast(b.hex, bg.hex) - contrast(a.hex, bg.hex))[0], hard = contrast(ink.hex, bg.hex) < EASY;
  return (
    <div className="flex flex-col gap-7">
      {row("Background color", bg.name, <div className="flex flex-col gap-4">{GROUPS.map(([id, name]) => (
        <div key={id} className="flex flex-col gap-2"><p className="text-sm text-muted-foreground">{name}</p><div className="flex flex-wrap gap-2.5">{SUNRISE.filter((c) => c.group === id).map((c) => <Dot key={c.id} hex={c.hex} name={c.name} on={c.id === now.bg} pick={() => set({ bg: c.id })} />)}</div></div>))}</div>)}
      {row("Words", ink.name, <><div className="flex flex-wrap gap-2.5">{inks.map((i) => <Dot key={i.id} hex={i.hex} name={i.name} on={i.id === now.ink} pick={() => set({ ink: i.id })} />)}</div>{hard ? <p className="text-base text-muted-foreground" role="status">{ink.name} is hard to read on {bg.name.toLowerCase()}. {best.name} is easier.</p> : null}</>)}
    </div>
  );
}

type Look = Pick<Design, "palette" | "cards" | "styles">;
const Style = ({ id, design, onChange, label, usual = "filled" }: { id: PartId; usual?: PartStyle; design: Look; onChange: (o: Partial<Look>) => void; label: string }) => { const now = design.styles?.[id] ?? usual; return row(label, "", <div className="flex flex-wrap gap-2">{PART_STYLES.map((s) => <button key={s.id} type="button" aria-pressed={s.id === now} className={chip(s.id === now)} onClick={() => onChange({ styles: { ...design.styles, [id]: s.id } })}>{s.name}</button>)}</div>); };

/** Info cards, one at a time. `shown` lists the ones on this graphic. */
export function CardControls({ design, shown, onChange }: { design: Look; shown: CardId[]; onChange: (o: Partial<Look>) => void }) {
  const [card, setCard] = useState<CardId>(shown[0]), id = shown.includes(card) ? card : shown[0], now = paletteParts(design.palette), usual = cardColors(now.bg), colorOf = (c: CardId) => swatch(design.cards?.[c] ?? usual[c])!;
  return (
    <div className="flex flex-col gap-7">
      {shown.length > 1 ? row("Card to change", "", <div className="flex flex-wrap gap-2">{CARDS.filter((c) => shown.includes(c.id)).map((c) => <button key={c.id} type="button" aria-pressed={c.id === id} onClick={() => setCard(c.id)} className={chip(c.id === id)}><span aria-hidden="true" className="h-4 w-4 rounded-full border border-black/15" style={{ background: colorOf(c.id).hex }} />{c.name}</button>)}</div>) : null}
      <Style id={id} design={design} onChange={onChange} label="Card style" />
      {(design.styles?.[id] ?? "filled") === "filled" ? row("Card color", colorOf(id).name, all(colorOf(id).id, (c) => onChange({ cards: { ...design.cards, [id]: c } }))) : null}
    </div>
  );
}

/** The call to action. */
export function ActionControls({ design, usual, onChange }: { design: Look; /** How this layout draws it to begin with. */ usual: PartStyle; onChange: (o: Partial<Look>) => void }) {
  const now = paletteParts(design.palette);
  return <div className="flex flex-col gap-7"><Style id="cta" design={design} usual={usual} onChange={onChange} label="Call to action style" />{(design.styles?.cta ?? usual) === "filled" ? row("Call to action color", swatch(now.accent)!.name, all(now.accent, (accent) => onChange({ palette: paletteId({ ...now, accent }) }))) : null}</div>;
}

/** A small picture of a background in the colors being used. */
export function BackgroundThumb({ background, palette, on, onPick }: { background: Background; palette: string; on: boolean; onPick: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Drawn only once it's on screen, so a long list doesn't slow the page.
  useEffect(() => {
    let old = false; const el = canvas.current; if (!el) return;
    const watch = new IntersectionObserver((seen) => { if (!seen.some((s) => s.isIntersecting)) return; watch.disconnect(); backgroundOnly(el, background.id, palette, 0.2, () => old).catch(console.error); }, { rootMargin: "200px" });
    watch.observe(el); return () => { old = true; watch.disconnect(); };
  }, [background.id, palette]);
  return <button type="button" aria-pressed={on} onClick={onPick} className={cn("w-[88px] rounded-lg text-left", ring)}><canvas ref={canvas} aria-hidden="true" className={cn("block aspect-[650/825] w-full rounded-lg border border-black/10 bg-muted", on && "ring-2 ring-primary ring-offset-2")} /><span className="mt-1.5 block text-sm leading-snug">{background.name}</span></button>;
}
