import { backgroundById, BACKGROUNDS, suits } from "./backgrounds.ts";
import { LAYOUTS, layoutById } from "./layouts.ts";
import { PALETTES } from "./palettes.ts";
import { random, shuffle } from "./random.ts";
import { fillIn, templateById } from "./templates.ts";
import type { Design, FormatId, Layout } from "./types.ts";

/** Layouts that work with what's been filled in so far. */
export function layoutsFor(design: Pick<Design, "template" | "format" | "text" | "photos">): Layout[] {
  const template = templateById(design.template), text = fillIn(template, design.text);
  const all = template.layouts.map(layoutById).filter((l) => !l.formats || l.formats.includes(design.format)), has = (id: string) => !!design.photos[id];
  const ready = all.filter((l) => (l.photos ?? []).every(has) && (l.needs ?? []).every((id) => text[id]));
  // With nothing ready yet, show one anyway. It says what's missing.
  return ready.length ? ready : all.slice(0, 1);
}
export const backgroundsFor = (layout: Layout) => layout.backgrounds.map(backgroundById);
export const palettesFor = (backgroundId: string) => PALETTES.filter((p) => suits(backgroundById(backgroundId), p.id));

/** After changing one choice, move the others to something that goes with it. */
export function settle(design: Design): Design {
  const layouts = layoutsFor(design), layout = layouts.find((l) => l.id === design.layout) ?? layouts[0], custom = design.background.startsWith("asset:");
  const background = !layout.backgrounds.length || custom || layout.backgrounds.includes(design.background) ? design.background : layout.backgrounds[0];
  const palettes = layout.backgrounds.length ? palettesFor(background) : PALETTES;
  return { ...design, layout: layout.id, background, palette: palettes.some((p) => p.id === design.palette) ? design.palette : palettes[0].id, decor: layout.decor.includes(design.decor) ? design.decor : "none" };
}

type Start = { template: string; format: FormatId; text: Design["text"]; photos: Design["photos"]; signOff?: boolean };
/**
 * Different designs from the same words and photos. Layouts take turns, and colors and backgrounds don't repeat until
 * they run out, so the choices look different from each other. The same seed gives the same set.
 */
export function variations(start: Start, { count = 8, seed = 1, avoid = [] as string[] } = {}): Design[] {
  const next = random(`${start.template}|${seed}`), layouts = shuffle(layoutsFor(start), next), out: Design[] = [];
  // Recently planned colors go last, so the feed doesn't get two alike in a row.
  const fresh = (ids: string[]) => { const mixed = shuffle(ids, next); return [...mixed.filter((id) => !avoid.includes(id)), ...mixed.filter((id) => avoid.includes(id))]; };
  const used = { palette: new Map<string, number>(), background: new Map<string, number>(), look: new Set<string>() };
  const least = (ids: string[], counts: Map<string, number>) => fresh(ids).sort((a, b) => (counts.get(a) ?? 0) - (counts.get(b) ?? 0));
  for (let turn = 0; out.length < count && turn < count * 6; turn++) {
    const layout = layouts[turn % layouts.length]; let pick: { palette: string; background: string } | null = null;
    if (!layout.backgrounds.length) pick = { palette: least(PALETTES.map((p) => p.id), used.palette)[0], background: "plain" };
    else for (const background of least(layout.backgrounds, used.background)) { const palette = least(palettesFor(background).map((p) => p.id), used.palette).find((id) => !used.look.has(`${layout.id}|${id}`)); if (palette) { pick = { palette, background }; break; } }
    // A photo that fills the frame hides colors, so one of those is enough.
    const look = `${layout.id}|${layout.backgrounds.length ? pick?.palette : ""}`; if (!pick || used.look.has(look)) continue;
    used.look.add(look); used.palette.set(pick.palette, (used.palette.get(pick.palette) ?? 0) + 1); used.background.set(pick.background, (used.background.get(pick.background) ?? 0) + 1);
    // Busy backgrounds go without decoration.
    const calm = ["plain", "glow", "dots"].includes(pick.background), decor = layout.decor.length && calm && next() < 0.8 ? shuffle(layout.decor, next)[0] : "none";
    out.push({ v: 1, template: start.template, format: start.format, layout: layout.id, ...pick, decor, text: start.text, photos: start.photos, signOff: start.signOff ?? false });
  }
  return out;
}

const WORDS = 600;
/** Check a design that came from outside, such as a browser. Unknown choices are refused, not guessed. */
export function readDesign(input: unknown): Design | null {
  const d = input as Partial<Design> | null; if (!d || typeof d !== "object" || d.v !== 1) return null;
  const template = templateById(String(d.template)); if (template.id !== d.template || !template.formats.includes(d.format as FormatId)) return null;
  if (!LAYOUTS.some((l) => l.id === d.layout) || !template.layouts.includes(d.layout!) || !PALETTES.some((p) => p.id === d.palette)) return null;
  if (typeof d.background !== "string" || !(BACKGROUNDS.some((b) => b.id === d.background) || /^asset:[\w-]{1,40}:(light|dark)$/.test(d.background)) || typeof d.decor !== "string" || d.decor.length > 20) return null;
  const text: Record<string, string> = {}, photos: Design["photos"] = {}, share = (v: unknown, low: number, high: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : undefined);
  for (const f of template.fields) { const v = d.text?.[f.id]; if (typeof v === "string" && v.trim()) text[f.id] = v.slice(0, Math.min(WORDS, f.max + 40)); }
  for (const s of template.photos) { const v = d.photos?.[s.id]; if (v && typeof v.asset === "string" && /^[\w-]{1,40}$/.test(v.asset)) photos[s.id] = { asset: v.asset, x: share(v.x, 0, 1), y: share(v.y, 0, 1), zoom: share(v.zoom, 1, 3) }; }
  return { v: 1, template: d.template, format: d.format!, layout: d.layout!, palette: d.palette!, background: d.background, decor: d.decor, text, photos, textSize: share(d.textSize, 0.7, 1.2), signOff: d.signOff === true };
}
/** Assets a design uses, for checking permission before it's approved. */
export const assetsIn = (d: Design) => { const layout = layoutById(d.layout), shown = new Set([...(layout.photos ?? []), ...(layout.extras ?? [])]); const back = layout.backgrounds.length ? /^asset:([\w-]+):/.exec(d.background)?.[1] : null; return [...new Set([...Object.entries(d.photos).filter(([slot]) => shown.has(slot)).map(([, u]) => u.asset), ...(back ? [back] : [])])]; };
