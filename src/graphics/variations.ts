import { backgroundById, BACKGROUNDS, homeColor, suits } from "./backgrounds.ts";
import { distinct } from "./compose.ts";
import { LAYOUTS, layoutById } from "./layouts.ts";
import { CARDS, FEED_MIX, MOODS, paletteId, swatch, PALETTES, paletteParts, readPalette, SUGGESTED } from "./palettes.ts";
import { PART_STYLES } from "./parts.ts";
import { TONES } from "./photos.ts";
import { random, shuffle } from "./random.ts";
import { fillIn, templateById } from "./templates.ts";
import type { Design, FormatId, Layout, Tone } from "./types.ts";

const shows = (l: Layout) => [...(l.photos ?? []), ...(l.extras ?? [])];
/** Layouts that work with what's been filled in so far. */
export function layoutsFor(design: Pick<Design, "template" | "format" | "text" | "photos">): Layout[] {
  const template = templateById(design.template), text = fillIn(template, design.text);
  const all = template.layouts.map(layoutById).filter((l) => !l.formats || l.formats.includes(design.format)), photos = distinct(design.photos), has = (id: string) => !!photos[id];
  const ready = all.filter((l) => (l.photos ?? []).every(has) && (l.needs ?? []).every((id) => text[id]));
  // Real photos come first. A layout of only words is for when there isn't one.
  if (template.photos.some((s) => has(s.id))) ready.sort((a, b) => Number(shows(b).some(has)) - Number(shows(a).some(has)));
  // With nothing ready yet, show one anyway. It says what's missing.
  return ready.length ? ready : all.slice(0, 1);
}
export const backgroundsFor = (layout: Layout) => layout.backgrounds.map(backgroundById).filter((b) => !b.retired);
export const palettesFor = (backgroundId: string) => PALETTES.filter((p) => suits(backgroundById(backgroundId), p.id));

/** After changing one choice, move the others to something that goes with it. */
export function settle(design: Design): Design {
  const layouts = layoutsFor(design), layout = layouts.find((l) => l.id === design.layout) ?? layouts[0], custom = design.background.startsWith("asset:");
  const background = !layout.backgrounds.length || custom || layout.backgrounds.includes(design.background) || (backgroundById(design.background).retired && layout.id === design.layout) ? design.background : layout.backgrounds[0];
  // On a picture, words turn dark or white to stay readable, unless someone chose the color of the words.
  const on = backgroundById(background), known = readPalette(design.palette) ? design.palette : PALETTES[0].id, chose = !!known.split("/")[1], { bg, accent } = paletteParts(known);
  const home = homeColor(on), palette = !layout.backgrounds.length || suits(on, known) || (chose && !home) ? known : home ? paletteId({ bg: home, accent: home === bg ? accent : undefined }) : paletteId({ bg, ink: on.words === "dark" ? "text" : "white", accent });
  return { ...design, layout: layout.id, background, palette };
}

/** Change the color. A background that comes in its own colors gives way to one that can take the new color. */
export function recolored(design: Design, to: string): Design {
  const { bg } = paletteParts(to), allowed = (id: string) => { const home = backgroundById(id).home; return !home || home.includes(bg); }, layout = layoutById(design.layout);
  return settle({ ...design, palette: to, background: allowed(design.background) ? design.background : layout.backgrounds.find((id) => allowed(id) && backgroundById(id).simple) ?? "plain" });
}

/** For a photo that was just added: when the layout shows no photos, move to one that does. The color and background stay when they can. */
export function showPhoto(design: Design): Design {
  const photos = distinct(design.photos), seen = (l: Layout) => shows(l).some((id) => photos[id]); if (seen(layoutById(design.layout))) return design;
  const layout = layoutsFor(design).find(seen); return layout ? settle({ ...design, layout: layout.id }) : design;
}

/** Layouts with room for a drawing next to the photo. */
const BESIDE = ["tall", "rise"];
type Start = { template: string; format: FormatId; text: Design["text"]; photos: Design["photos"]; signOff?: boolean };
/**
 * Different designs from the same words and photos. Layouts, backgrounds, photo treatments and colors each take turns, so nearby choices differ in shape and not only in color.
 * `avoid` holds colors, layouts, backgrounds and photo treatments from recent posts. They go last, so the feed keeps changing. The same seed gives the same set.
 */
export function variations(start: Start, { count = 8, seed = 1, avoid = [] as string[] } = {}): Design[] {
  const next = random(`${start.template}|${seed}`), late = (id: string) => Number(avoid.includes(id)), ready = layoutsFor(start), out: Design[] = [], first = Math.floor(next() * FEED_MIX.length);
  // The template's own shape leads, unless a recent post already used it.
  const layouts = [ready[0], ...shuffle(ready.slice(1), next)].sort((a, b) => late(a.id) - late(b.id)), plain = layouts.some((l) => l.simple) ? layouts.filter((l) => l.simple) : layouts, photos = distinct(start.photos), used = new Map<string, number>(), looks = new Set<string>();
  const least = <T extends string>(ids: T[], kind: string) => shuffle(ids, next).sort((a, b) => late(a) - late(b) || (used.get(kind + a) ?? 0) - (used.get(kind + b) ?? 0)), took = (kind: string, id: string) => used.set(kind + id, (used.get(kind + id) ?? 0) + 1);
  for (let turn = 0; out.length < count && turn < count * 6; turn++) {
    // Bright, light, medium and dark take turns in the share we want across the feed. Any other color is a fallback.
    // A photo across the bottom gets a solid color behind it, so no piece of a drawing peeks out from under it. Without one, a drawing keeps it from being one color.
    const layout = plain[turn % plain.length], mood = MOODS[FEED_MIX[(first + out.length) % FEED_MIX.length]] as readonly string[], colors = SUGGESTED.map((p) => p.id);
    const covered = !BESIDE.includes(layout.id) && shows(layout).some((id) => photos[id]), background = least(layout.backgrounds.filter((b) => backgroundById(b).set === "simple" && (b === "plain") === covered), "back ")[0] ?? "plain", palette = least(colors.filter((id) => suits(backgroundById(background), id)), "color ").sort((a, b) => Number(mood.includes(b)) - Number(mood.includes(a))).find((id) => !looks.has(`${layout.id}|${id}|${background}`));
    // Photos keep their own color. The other treatments can be picked by hand.
    const tone = layout.tones && shows(layout).some((id) => photos[id]) ? (layout.tones.includes("color") ? "color" : layout.tones[0]) : undefined;
    if (layout.backgrounds.length) took("back ", background); if (!palette) continue; if (tone) took("tone ", tone);
    looks.add(`${layout.id}|${palette}|${background}`); took("color ", palette);
    out.push({ v: 1, template: start.template, format: start.format, layout: layout.id, palette, background, ...(tone ? { tone } : {}), ...(layout.middle && !templateById(start.template).centered && turn % 4 === 2 ? { align: "center" as const } : {}), text: start.text, photos: start.photos, signOff: start.signOff ?? false });
  }
  return out;
}

/** Photos used as the whole background. Each one is a layout and a photo treatment, picked together like any other background. */
export const PHOTO_BACKGROUNDS: { id: string; name: string; layout: string; tone: Tone }[] = [
  { id: "photo-caption", name: "Photo with a caption", layout: "caption", tone: "color" }, { id: "photo-card", name: "Photo with a caption card", layout: "caption-card", tone: "color" },
  { id: "photo-full", name: "Full photo", layout: "documentary", tone: "color" }, { id: "photo-leak", name: "Photo with a light leak", layout: "documentary", tone: "leak" }, { id: "photo-motion", name: "Photo with motion", layout: "documentary", tone: "motion" },
  { id: "photo-riso", name: "Two-ink photo", layout: "documentary", tone: "riso" }, { id: "photo-collage", name: "One-color collage", layout: "mosaic", tone: "tint" }, { id: "photo-side", name: "Photo down one side", layout: "tall", tone: "color" },
];
/** The photo backgrounds a kind of post can use, and whether its photos are in yet. */
export const photoBackgroundsFor = (design: Design) => { const ready = new Set(layoutsFor(design).map((l) => l.id)); return PHOTO_BACKGROUNDS.filter((b) => templateById(design.template).layouts.includes(b.layout)).map((b) => ({ ...b, ready: ready.has(b.layout) })); };
/** How a design's photos are treated. Until someone picks a treatment, it's the layout's first one. */
export const toneOf = (d: Pick<Design, "layout" | "tone">): Tone => d.tone ?? layoutById(d.layout).tones?.[0] ?? "color";
/** The photo background a design is using, if any. */
export const photoBackground = (d: Pick<Design, "layout" | "tone">) => PHOTO_BACKGROUNDS.find((b) => b.layout === d.layout && b.tone === toneOf(d)) ?? null;
/** Every drawn background this post can use, even while a photo covers everything. */
export function anyBackground(design: Design) { const now = layoutById(design.layout), from = now.backgrounds.length ? now : layoutsFor(design).find((l) => l.backgrounds.length); return from ? { layout: from.id, list: backgroundsFor(from) } : null; }

const WORDS = 600;
/** Check a design that came from outside, such as a browser. Unknown choices are refused, not guessed. */
export function readDesign(input: unknown): Design | null {
  const d = input as Partial<Design> | null; if (!d || typeof d !== "object" || d.v !== 1) return null;
  const template = templateById(String(d.template)); if (template.id !== d.template || !template.formats.includes(d.format as FormatId)) return null;
  if (!LAYOUTS.some((l) => l.id === d.layout) || !template.layouts.includes(d.layout!) || typeof d.palette !== "string" || !readPalette(d.palette)) return null;
  if (typeof d.background !== "string" || !(BACKGROUNDS.some((b) => b.id === d.background) || /^asset:[\w-]{1,40}:(light|dark)$/.test(d.background))) return null;
  const text: Record<string, string> = {}, photos: Design["photos"] = {}, share = (v: unknown, low: number, high: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : undefined);
  for (const f of template.fields) { const v = d.text?.[f.id]; if (typeof v === "string" && v.trim()) text[f.id] = v.slice(0, Math.min(WORDS, f.max + 40)); }
  for (const s of template.photos) { const v = d.photos?.[s.id]; if (v && typeof v.asset === "string" && /^[\w-]{1,40}$/.test(v.asset)) photos[s.id] = { asset: v.asset, x: share(v.x, 0, 1), y: share(v.y, 0, 1), zoom: share(v.zoom, 1, 3) }; }
  return { v: 1, template: d.template, format: d.format!, layout: d.layout!, palette: d.palette!, background: d.background, text, photos, ...(d.cards && typeof d.cards === "object" ? { cards: Object.fromEntries(CARDS.flatMap(({ id }) => { const c = d.cards![id]; return typeof c === "string" && swatch(c) ? [[id, c]] : []; })) } : {}), ...(d.styles && typeof d.styles === "object" ? { styles: Object.fromEntries([...CARDS.map((c) => c.id), "cta" as const].flatMap((id) => { const v = d.styles![id]; return PART_STYLES.some((x) => x.id === v) ? [[id, v]] : []; })) } : {}), ...(TONES.some((t) => t.id === d.tone) ? { tone: d.tone } : {}), ...(d.align === "left" || d.align === "center" ? { align: d.align } : {}), ...(d.heading === "display" || d.heading === "caps" ? { heading: d.heading } : {}), textSize: share(d.textSize, 0.7, 1.2), signOff: d.signOff === true };
}
/** Assets a design uses, for checking permission before it's approved. */
export const assetsIn = (d: Design) => { const layout = layoutById(d.layout), shown = new Set(shows(layout)); const back = layout.backgrounds.length ? /^asset:([\w-]+):/.exec(d.background)?.[1] : null; return [...new Set([...Object.entries(d.photos).filter(([slot]) => shown.has(slot)).map(([, u]) => u.asset), ...(back ? [back] : [])])]; };
