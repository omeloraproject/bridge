import { LAYOUTS, layoutById } from "./layouts.ts";
import { readPalette } from "./palettes.ts";
import { BACKGROUNDS } from "./backgrounds.ts";
import { templateById } from "./templates.ts";
import { layoutsFor, readDesign, settle } from "./variations.ts";
import type { Design } from "./types.ts";

/* Designs saved before a layout, color or background was replaced. Add a line here whenever one is taken away, so posts that use it still open. */

/** The closest layouts we have now, best first. The first one that works with the post's words and photos is used. */
const LAYOUT: Record<string, string[]> = {
  "big-type": ["statement", "open"], centered: ["statement", "open"], card: ["statement", "open"], partners: ["band", "statement"],
  "photo-top": ["below"], "side-photo": ["tall", "circle", "below"], snapshots: ["collage", "prints", "below"], editorial: ["documentary", "quote-full", "clean"], cover: ["documentary", "full"],
  spotlight: ["welcome"], event: ["speaker"], "number-photo": ["number-full"],
};
const PALETTE: Record<string, string> = { sunrise: "tangerine", marigold: "sunflower", grape: "plum", paper: "butter" };
/** Every drawing we took away, by the simple one that's closest to it. */
const BACKGROUND: Record<string, string> = Object.fromEntries(Object.entries({
  plain: "glow ruled dots mesh sweep halo light echo copier sheets cutouts blocks bars contour halftone arcs strokes tiles ripples checks warp grid repeat sideways folds leak motion riso strata offset stairs overlap lenses fade grain squiggle strip clouds moon globe heart petals blooms blossom sprout leaves simple-flower",
  "simple-sun": "sunrise sunny dawn rays horizon rainbow savanna", "simple-wave": "swell waves", "simple-hills": "hills terrain", "simple-peaks": "ridges", "simple-houses": "rooftops", "simple-city": "skyline", "simple-river": "river",
}).flatMap(([now, old]) => old.split(" ").map((id) => [id, now])));

/**
 * Read a design that we saved ourselves. One made with choices we no longer have gets the closest ones we do, and `redrawn` says its look has changed.
 * A design from a browser goes through `readDesign`, which refuses what it doesn't know.
 */
export function openDesign(saved: unknown): { design: Design | null; redrawn: boolean } {
  const same = readDesign(saved); if (same) return { design: same, redrawn: false };
  const d = saved as Partial<Design> | null, none = { design: null, redrawn: false };
  if (!d || typeof d !== "object" || typeof d.layout !== "string" || typeof d.palette !== "string" || typeof d.background !== "string") return none;
  const template = templateById(String(d.template)), palette = PALETTE[d.palette] ?? d.palette, background = BACKGROUND[d.background] ?? d.background;
  const known = LAYOUTS.some((l) => l.id === d.layout) || !!LAYOUT[d.layout]; if (template.id !== d.template || !known || !readPalette(palette)) return none;
  // Check the words and photos first, with a layout the template has, so picking the real one can trust them.
  const read = readDesign({ ...d, layout: template.layouts[0], palette, background: BACKGROUNDS.some((b) => b.id === background) || background.startsWith("asset:") ? background : "" }); if (!read) return none;
  const ready = layoutsFor(read).map((l) => l.id), layout = [d.layout, ...(LAYOUT[d.layout] ?? [])].find((id) => ready.includes(id)) ?? ready[0];
  const design = readDesign(settle({ ...read, layout, ...(d.layout === "centered" ? { align: "center" as const } : {}) }));
  // Under a photo that covers everything, nobody can see that the background changed.
  return { design, redrawn: !(design && design.layout === d.layout && design.palette === d.palette && !layoutById(design.layout).backgrounds.length) };
}

/** Every picture a saved design names, shown or not. It reads the saved data as it is, so it still works when the design can't be opened. */
export function assetsNamed(saved: unknown): string[] {
  const d = saved as { photos?: unknown; background?: unknown } | null; if (!d || typeof d !== "object") return [];
  const photos = d.photos && typeof d.photos === "object" ? Object.values(d.photos as Record<string, { asset?: unknown } | null>).map((p) => p?.asset) : [], back = typeof d.background === "string" ? /^asset:([\w-]+)/.exec(d.background)?.[1] : null;
  return [...new Set([...photos, back].filter((id): id is string => typeof id === "string" && !!id))];
}
