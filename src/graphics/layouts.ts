import { FORMATS } from "./formats.ts";
import { pieceOf } from "./parts.ts";
import type { Area, BoxNode, CardId, FormatId, Layer, Layout, LayoutNode, PartId, PartStyle, PhotoNode, TextNode, Tone } from "./types.ts";

/* Short ways to write common boxes. The result is plain data. */
const col = (children: LayoutNode[], o: Partial<BoxNode> = {}): BoxNode => ({ k: "col", children, ...o });
const row = (children: LayoutNode[], o: Partial<BoxNode> = {}): BoxNode => ({ k: "row", children, ...o });
const push: LayoutNode = { k: "space", grow: 1 };
const text = (field: string, size: [number, number], o: Partial<TextNode> = {}): TextNode => ({ k: "text", field, font: "text", weight: 500, size, lines: 6, leading: 1.32, ...o });
/** The category, small and plain. It never competes with the headline. */
const label = (o: Partial<TextNode> = {}) => text("label", [31, 23], { font: "caps", lines: 1, tracking: -0.01, ...o });
/** The same, outlined, for posts that ask people to do something. */
const tag = (o: Partial<TextNode> = {}) => label({ size: [30, 23], box: { line: "ink", x: 0.6, y: 0.5, radius: 0.5 }, ...o });
const kicker = (o: Partial<TextNode> = {}) => text("kicker", [46, 28], { font: "caps", lines: 1, tracking: -0.03, ...o });
/** Every headline is this size, unless it's long and has to shrink. */
const HEAD = 102;
/** Loud: heavy Inter in capitals. */
const loud = (big: number, o: Partial<TextNode> = {}) => text("title", [big, 38], { font: "caps", lines: 3, tracking: -0.05, leading: 0.97, top: true, ...o });
/** Calm: Sora, the way it's written. */
const calm = (big: number, o: Partial<TextNode> = {}) => text("title", [big, 42], { font: "display", weight: 700, tracking: -0.05, leading: 1.06, top: true, ...o });
const body = (o: Partial<TextNode> = {}) => text("body", [43, 29], { lines: 7, color: "soft", ...o });
const fine = (field: string, o: Partial<TextNode> = {}) => text(field, [28, 22], { weight: 600, lines: 2, leading: 1.25, ...o });
/** A call to action on its own card, for posts where it's the point. */
const button = (o: Partial<TextNode> = {}) => text("cta", [37, 25], { font: "caps", lines: 2, leading: 1.1, tracking: -0.02, color: "onAccent", box: { fill: "accent", x: 0.85, y: 0.72, radius: 0.55 }, ...o });
const card = (id: CardId, size: [number, number], o: Partial<TextNode> = {}) => text(id, size, { font: "caps", leading: 1.08, tracking: -0.03, color: `on:${id}`, box: { fill: `card:${id}`, x: 0.62, y: 0.56, radius: 0.42 }, ...o });
const frame = (slot: string, o: Partial<PhotoNode> = {}): PhotoNode => ({ k: "photo", slot, shape: "rounded", ...o });

/** What changes between shapes: text scale and the room at the top, bottom and sides. Photos may go lower than words on a story. */
type Shape = { id: FormatId; k: number; t: number; b: number; low: number; s: number };
const SHAPES: Record<FormatId, Shape> = { portrait: { id: "portrait", k: 1, t: 66, b: 62, low: 60, s: 60 }, square: { id: "square", k: 0.74, t: 50, b: 48, low: 48, s: 56 }, story: { id: "story", k: 1.1, t: 256, b: 332, low: 120, s: 64 }, poster: { id: "poster", k: 1, t: 70, b: 64, low: 64, s: 64 } };
const everywhere = (make: (f: Shape) => Layer[]): Pick<Layout, "layers" | "layersBy"> => ({ layers: make(SHAPES.portrait), layersBy: { square: make(SHAPES.square), story: make(SHAPES.story), poster: make(SHAPES.poster) } });
const page = (f: Shape, children: LayoutNode[], o: Partial<BoxNode> = {}, at?: Area): Layer => ({ k: "content", area: "full", at, node: col(children, { gap: 34 * f.k, pad: [f.t, f.s, f.b, f.s], ...o }) });
/** Words at the top, then one photo across the whole lower half. A cut-out stands on the bottom edge instead. A `whole` picture keeps its frame, so nothing is cropped. */
const over = (f: Shape, words: LayoutNode[], o: Partial<BoxNode> = {}, whole = false, bleed = 0.36) => page(f, [...words, frame("photo", { grow: 1, min: f.id === "square" ? 330 : 440, stand: true, whole, bleed: whole ? undefined : bleed })], { pad: [f.t, f.s, f.low, f.s], ...o });
const about = (o: Partial<TextNode> = {}) => body({ color: "ink", wide: 0.9, lines: 4, weight: 500, ...o });

/** Shown under "More backgrounds" for layouts of only words. */
export const EXTRA = ["fade", "grain", "sky", "peach", "leaf", "sunset"];
/** Our first drawings. They're kept so older posts still open, but they aren't offered. */
export const SCENES = ["clouds", "moon", "waves", "globe", "heart", "blossom", "rainbow", "savanna", "sprout", "leaves"];
/** Light and texture. They go behind anything. */
const SOFT = ["mesh", "sweep", "halo", "light", "copier", "contour", "echo", "halftone", "plain"];
/** Bold shapes in the lower part. They need open room there. */
const BOLD = ["cutouts", "blocks", "bars", "sheets"];
/** Behind photos: nothing that fights with them. */
const CALM = ["mesh", "sweep", "light", "copier", "contour", "plain", "halo", "fade", "grain"];
const FULL: Tone[] = ["film", "tint", "duo", "halftone", "mono", "copy", "blur"];
/** Bare shapes in flat colors. */
export const SIMPLE = ["simple-sun", "simple-wave", "simple-hills", "simple-peaks", "simple-houses", "simple-city", "simple-river", "simple-flower"];
/** The second collection, and the ones from the first that go with it. */
export const NEW = [...SIMPLE, "petals", "blooms", "ripples", "terrain", "checks", "warp", "grid", "rays", "repeat", "sideways", "dawn", "folds", "leak", "motion", "horizon", "swell", "ridges", "rooftops", "skyline", "river", "riso", "strata", "strokes", "arcs", "tiles", "plain"];
const more = (first: string[]) => [...new Set([...SIMPLE, ...first, ...NEW])];
/** Words in a narrow column, with a photo next to them. */
const beside = (f: Shape): LayoutNode[] => [label(), kicker(), loud(HEAD * f.k), about({ size: [40 * f.k, 25], lines: 8, wide: 1 }), push, fine("source", { size: [24, 19], weight: 500, lines: 3 }), button({ size: [33, 21] })];
const whole: Layer = { k: "photo", slot: "photo", at: [0, 0, 1, 1], full: true };
/** A picture in the room under the words. */
const under = (slot: string, at: Area, o: Partial<Extract<Layer, { k: "photo" }>> = {}): Layer => ({ k: "photo", slot, at, rest: true, ...o });
const foot = (f: Shape, children: LayoutNode[]): Layer => ({ k: "content", area: "full", foot: true, node: col([push, ...children], { gap: 24 * f.k, pad: [f.t, f.s, f.b, f.s] }) });

/** A sentence, not a heading: Sora, the way it's written. Words with stars around them take the color. */
const caption = (big: number, o: Partial<TextNode> = {}) => text("title", [big, 38], { font: "display", weight: 700, lines: 5, tracking: -0.04, leading: 1.14, ...o });

export const LAYOUTS: Layout[] = [
  // The simplest three. A photo with a short caption, the same with the caption on a card, and one flat color with people rising out of a photo.
  { id: "caption", simple: true, name: "Photo with a caption", caption: true, photos: ["photo"], needs: ["title"], backgrounds: [], tones: ["color", "film", "mono"], ...everywhere((f) => [{ ...whole, caption: "dark" }, foot(f, [caption(74 * f.k, { color: "white", mark: "mark", top: false }), body({ size: [33 * f.k, 23], color: "white", weight: 500, lines: 3, wide: 0.94 })])]) },
  { id: "caption-card", simple: true, name: "Photo with a caption card", caption: true, photos: ["photo"], needs: ["title"], backgrounds: [], tones: ["color", "film", "mono"], ...everywhere((f) => [{ ...whole, caption: "none" }, foot(f, [col([caption(54 * f.k, { lines: 5, size: [54 * f.k, 30], leading: 1.16 })], { fill: "bg", radius: 26, pad: [40 * f.k, 42, 40 * f.k, 42] })])]) },
  { id: "block", simple: true, name: "One color with people", photos: ["photo"], extras: ["photo2"], backgrounds: ["plain", ...NEW.filter((b) => b !== "plain")], tones: ["color", "film", "mono"], ...everywhere((f) => [page(f, [label(), loud(112 * f.k, { size: [112 * f.k, 40] }), about({ wide: 0.84, lines: 3 }), button({ size: [33 * f.k, 22] }), frame("photo", { grow: 1, min: f.id === "square" ? 330 : 440, bleed: 0.47, shape: "curve", stand: true, pop: "photo2" })], { align: "center", pad: [f.t + 24 * f.k, f.s, f.low, f.s], gap: 32 * f.k })]) },
  { id: "crowd", simple: true, name: "People at the bottom", photos: ["photo"], backgrounds: more(["echo", "halftone", "mesh", "halo", "contour", "sweep", "copier", "light", "plain", "fade", "grain"]), tones: ["color", "copy", "mono", "tint", "halftone"], ...everywhere((f) => [over(f, [tag(), kicker(), loud(HEAD * f.k), about({ weight: 600 }), button()])]) },
  { id: "below", simple: true, name: "Photo that fades in", photos: ["photo"], backgrounds: more(["mesh", "echo", "copier", "contour", "halftone", "plain", "fade", "grain"]), tones: ["tint", "film", "color", "duo", "halftone", "mono"], ...everywhere((f) => [over(f, [label(), loud(HEAD * f.k), about(), fine("source", { size: [24, 20], weight: 500 }), button({ size: [33, 23] })])]) },
  { id: "recap", simple: true, name: "Wrap-up", photos: ["photo"], backgrounds: more([...SOFT, "fade", "grain"]), ...everywhere((f) => [over(f, [label(), loud(HEAD * f.k, { lines: 2 }), about(), button({ size: [33, 23] })], {}, true)]) },
  {
    id: "photo-row", name: "Row of photos", photos: ["photo", "photo2"], extras: ["photo3"], backgrounds: more(CALM), tones: ["film", "color", "mono", "tint"],
    ...everywhere((f) => [page(f, [label(), loud(HEAD * f.k), about(), fine("org"), row([frame("photo", { grow: 1, min: 300 }), frame("photo2", { grow: 1, min: 300 }), frame("photo3", { grow: 1, min: 300 })], { grow: 1, min: 300, gap: 24, pad: [16, -190, 0, -190] })], { pad: [f.t, f.s, f.low + 40, f.s] })]),
  },
  { id: "number", simple: true, name: "Big number", needs: ["stat"], extras: ["photo"], backgrounds: more([...SOFT, ...BOLD, "fade", "grain"]), tones: ["color", "copy", "tint", "halftone"], ...everywhere((f) => [over(f, [label(), { k: "space", h: 14 }, text("stat", [370 * f.k, 96], { font: "display", weight: 800, lines: 1, tracking: -0.055, leading: 1, top: true }), calm(58 * f.k, { size: [58 * f.k, 34], top: false, lines: 2, tracking: -0.035 }), about({ size: [39, 26], lines: 3 }), fine("org", { size: [29, 22], weight: 500 })], { gap: 26 * f.k })]) },
  { id: "quote", simple: true, name: "Quote", needs: ["title"], extras: ["photo"], backgrounds: more([...SOFT, "fade", "grain"]), tones: ["color", "copy", "halftone", "tint"], ...everywhere((f) => [over(f, [label(), calm(84 * f.k, { size: [84 * f.k, 40], weight: 600, lines: 7, leading: 1.12 }), col([text("name", [40 * f.k, 26], { font: "display", weight: 700, lines: 2, leading: 1.12, tracking: -0.04 }), fine("role", { weight: 500 }), body({ size: [27, 22], lines: 3, color: "ink" })], { gap: 10 })])]) },
  {
    // Webinars and AMAs. Always in this order and in these places. Only the colors, background and photo change.
    id: "speaker", simple: true, name: "Webinar", photos: ["photo"], needs: ["day"], backgrounds: more([...SOFT, "snowy", ...EXTRA]), tones: ["color", "mono", "film"],
    ...everywhere((f) => { const y = { portrait: 0.45, square: 0.46, story: 0.46, poster: 0.45 }[f.id], side = f.id === "square" ? 0.5 : 0.47; return [
      { k: "photo", slot: "photo", at: [-0.1, y, 0.92, 1.03 - y], lean: "left", when: "cutout" }, { k: "photo", slot: "photo", at: [0.046, y + 0.02, 0.5, 0.98 - y - 0.036], shape: "rounded", when: "whole" },
      page(f, [label(), kicker(), loud(HEAD * f.k, { lines: 2 }), about({ size: [38 * f.k, 25], lines: 3, wide: 0.94 })], { gap: 24 * f.k, pad: [f.t, f.s, 0, f.s] }, [0, 0, 1, y + 0.02]),
      page(f, [push, col([card("when", [44 * f.k, 26], { field: "weekday", box: undefined, lines: 1 }), card("when", [44 * f.k, 26], { field: "monthday", box: undefined, lines: 1 }), text("time", [30 * f.k, 22], { weight: 600, color: "on:when", lines: 2, leading: 1.2 }), text("where", [27 * f.k, 21], { color: "on:when", lines: 2, leading: 1.2 })], { fill: "card:when", radius: 20, pad: [26, 28, 26, 28], gap: 13 }), card("name", [42 * f.k, 25], { lines: 2 }), card("role", [28 * f.k, 21], { font: "text", weight: 600, tracking: -0.015, leading: 1.22, lines: 4, box: { fill: "card:role", x: 0.9, y: 0.75, radius: 0.6 } }), button({ size: [36 * f.k, 24] })], { gap: 14, align: "end", pad: [0, 50, f.b, 0] }, [1 - side, y, side, 1 - y]),
    ]; }),
  },
  { id: "welcome", simple: true, name: "Portrait", photos: ["photo"], needs: ["name"], backgrounds: more([...SOFT, "fade", "grain"]), tones: ["color", "copy", "mono", "tint"], ...everywhere((f) => [over(f, [label(), text("name", [HEAD * f.k, 52], { font: "caps", lines: 2, tracking: -0.05, leading: 0.97, top: true }), text("role", [42 * f.k, 27], { font: "display", weight: 600, lines: 2, leading: 1.15, tracking: -0.03 }), about({ size: [39 * f.k, 26] })])]) },
  { id: "statement", simple: true, middle: true, name: "Words only", needs: ["title"], backgrounds: more([...BOLD, ...SOFT, "snowy", ...EXTRA]), ...everywhere((f) => [page(f, [label(), kicker(), loud(HEAD * f.k), about({ size: [46 * f.k, 28], lines: 7 }), button(), fine("source"), col([fine("org"), fine("when", { weight: 500 })], { gap: 8 }), push])]) },
  { id: "full", middle: true, name: "Full photo", photos: ["photo"], backgrounds: [], tones: FULL, ...everywhere((f) => [whole, page(f, [label(), kicker(), loud(HEAD * f.k), about({ wide: 0.84 }), push, fine("source", { size: [24, 20], weight: 500 }), fine("where"), button({ size: [35, 24] })])]) },
  { id: "bookend", middle: true, name: "Full photo, words at both ends", photos: ["photo"], backgrounds: [], tones: ["tint", "film", "halftone", "duo", "mono", "blur"], ...everywhere((f) => [whole, page(f, [label(), kicker(), loud(HEAD * 1.12 * f.k), push, about({ wide: 0.96, lines: 5 }), fine("source", { size: [24, 20], weight: 500 }), button({ size: [35, 24] })])]) },
  { id: "torn", name: "Torn photo", photos: ["photo"], backgrounds: more(CALM), tones: ["color", "film", "mono", "halftone", "duo"], ...everywhere((f) => [page(f, [label(), kicker(), loud(HEAD * f.k), about(), fine("source", { size: [24, 20], weight: 500 }), button({ size: [33, 23] }), frame("photo", { grow: 1, min: f.id === "square" ? 300 : 440, shape: "torn", bleed: 0.38, tilt: -3.2 })], { pad: [f.t, f.s, f.low, f.s] })]) },
  { id: "band", middle: true, name: "Photo across the middle", photos: ["photo"], backgrounds: more(CALM), tones: ["film", "color", "mono", "tint", "duo", "copy"], ...everywhere((f) => [page(f, [label(), loud(HEAD * f.k), frame("photo", { grow: 1, min: f.id === "square" ? 300 : 440, across: true, shape: "torn", tilt: 1.6 }), about({ wide: 0.96, lines: 4 }), { k: "space", h: 2 }, fine("source", { size: [24, 20], weight: 500 }), button({ size: [33, 23] })], { gap: 40 * f.k })]) },
  { id: "circle", name: "Photo in a circle", photos: ["photo"], backgrounds: more(["mesh", "bars", "contour", "copier", "light", "plain", "sweep"]), tones: ["film", "color", "duo", "halftone", "tint"], ...everywhere((f) => { const d = f.id === "square" ? 0.72 : 0.98, tall = (d * FORMATS[f.id].w) / (FORMATS[f.id].h * 0.52); return [under("photo", [1.07 - d, 0, d, tall], { shape: "circle" }), page(f, [label(), kicker(), loud(HEAD * f.k), about({ wide: 0.88 }), fine("source", { size: [24, 20], weight: 500 })]), foot(f, [button({ size: [35, 24] })])]; }) },
  { id: "collage", name: "Paper collage", photos: ["photo", "photo2"], extras: ["photo3"], backgrounds: more(["copier", "mesh", "contour", "plain", "sweep", "light"]), tones: ["color", "film", "mono", "copy", "halftone"], ...everywhere((f) => [under("photo3", [0.5, 0.025, 0.56, 0.47], { shape: "torn", tilt: 5 }), under("photo", [-0.06, 0.06, 0.68, 0.62], { shape: "torn", tilt: -4 }), under("photo2", [0.36, 0.42, 0.7, 0.64], { shape: "torn", tilt: 3 }), page(f, [label(), kicker(), loud(HEAD * f.k), about({ lines: 3 })]), foot(f, [button({ size: [35, 24] })])]) },
  { id: "prints", name: "Photo prints", photos: ["photo", "photo2"], backgrounds: more(["sweep", "copier", "contour", "mesh", "light", "plain", "echo"]), tones: ["film", "color", "mono"], ...everywhere((f) => [under("photo", [0.07, 0.05, 0.56, 0.62], { shape: "print", tilt: -5 }), under("photo2", [0.4, 0.34, 0.53, 0.56], { shape: "print", tilt: 4 }), page(f, [label(), kicker(), loud(HEAD * f.k), about({ lines: 3 })]), foot(f, [button({ size: [35, 24] })])]) },
  { id: "figure", name: "Person to one side", photos: ["photo"], backgrounds: more(["copier", "halo", "echo", "mesh", "halftone", "light", "contour", "plain"]), tones: ["copy", "color", "tint", "halftone", "mono"], ...everywhere((f) => [under("photo", [0.2, -0.04, 0.92, 1.08], { lean: "right", when: "cutout" }), under("photo", [0.24, 0.02, 0.9, 1.2], { shape: "torn", tilt: -3, when: "whole" }), page(f, [label(), kicker(), loud(HEAD * f.k), about({ wide: 0.8 })]), foot(f, [button({ size: [35, 24] })])]) },
  { id: "number-full", name: "Big number on a photo", needs: ["stat"], photos: ["photo"], backgrounds: [], tones: ["halftone", "tint", "duo", "blur", "mono"], ...everywhere((f) => [whole, page(f, [label(), text("stat", [430 * f.k, 96], { font: "display", weight: 800, lines: 1, tracking: -0.06, leading: 0.98, top: true }), calm(62 * f.k, { size: [62 * f.k, 34], top: false, lines: 2, tracking: -0.035, wide: 0.9 }), push, about({ size: [40, 26], lines: 3 }), fine("org", { size: [27, 21], weight: 500 })], { gap: 24 * f.k })]) },
  { id: "quote-full", middle: true, name: "Quote on a photo", needs: ["title"], photos: ["photo"], backgrounds: [], tones: ["tint", "mono", "blur", "duo", "halftone"], ...everywhere((f) => [whole, page(f, [label(), calm(80 * f.k, { size: [80 * f.k, 40], weight: 600, lines: 7, leading: 1.12 }), push, col([text("name", [40 * f.k, 26], { font: "display", weight: 700, lines: 2, leading: 1.12, tracking: -0.04 }), fine("role", { weight: 500 }), body({ size: [27, 22], lines: 3, color: "ink" })], { gap: 10 })])]) },
  { id: "open", middle: true, name: "Words with open space", needs: ["title"], backgrounds: more([...SOFT, "fade", "grain"]), ...everywhere((f) => [page(f, [label(), kicker(), loud(HEAD * 1.22 * f.k), push, about({ size: [46 * f.k, 28], lines: 6, wide: 0.86 }), fine("source"), button()])]) },
  { id: "clean", simple: true, name: "Just the photo", photos: ["photo"], backgrounds: more(CALM), tones: ["color", "film", "mono", "tint"], ...everywhere((f) => [over(f, [text("title", [62 * f.k, 34], { font: "display", weight: 700, lines: 2, leading: 1.1, tracking: -0.04, top: true }), fine("where", { size: [32, 24] }), fine("when", { weight: 500 })], { gap: 12 }, false, 0)]) },
  { id: "documentary", middle: true, name: "Full photo in its own color", photos: ["photo"], backgrounds: [], tones: ["color", "leak", "motion", "riso", "film"], ...everywhere((f) => [{ ...whole, local: true }, page(f, [label(), kicker(), loud(HEAD * f.k), about({ wide: 0.8, lines: 3 }), push, fine("source", { size: [24, 20], weight: 500 }), button({ size: [35, 24] })])]) },
  { id: "curve", name: "Photo under a curve", photos: ["photo"], backgrounds: NEW, tones: ["color", "film", "leak", "riso", "tint"], ...everywhere((f) => [page(f, [label(), kicker(), loud(HEAD * f.k), about(), fine("source", { size: [24, 20], weight: 500 }), button({ size: [35, 24] }), frame("photo", { grow: 1, min: f.id === "square" ? 330 : 440, bleed: 0.4, shape: "curve" })], { pad: [f.t, f.s, f.low, f.s] })]) },
  // Photos that share the top of the graphic with the headline. The words keep to one side, so they never cross.
  { id: "tall", simple: true, name: "Photo down one side", photos: ["photo"], backgrounds: NEW, tones: ["color", "film", "leak", "riso", "motion"], ...everywhere((f) => [{ k: "photo", slot: "photo", at: [0.57, 0, 0.43, 1] }, page(f, beside(f), { pad: [f.t, 30, f.b, f.s] }, [0, 0, 0.57, 1])]) },
  { id: "rise", simple: true, name: "Photo beside the headline", photos: ["photo"], backgrounds: NEW, tones: ["color", "film", "tint", "riso"], ...everywhere((f) => { const [top, low] = f.id === "story" ? [0.13, 0.87] : [0.045, 0.955]; return [{ k: "photo", slot: "photo", at: [0.42, f.id === "square" ? 0.1 : 0.2, 0.68, f.id === "square" ? 0.92 : 0.82], lean: "right", when: "cutout" }, { k: "photo", slot: "photo", at: [0.6, top, 0.46, low], shape: "arch", when: "whole" }, page(f, beside(f), { pad: [f.t, 34, f.b, f.s] }, [0, 0, 0.6, 1])]; }) },
  { id: "mosaic", name: "Photo collage", photos: ["photo", "photo2"], extras: ["photo3"], backgrounds: NEW, tones: ["tint", "color", "riso", "mono", "film"], ...everywhere((f) => { const y = f.id === "story" ? 0.52 : f.id === "square" ? 0.6 : 0.5, x = 0.62; return [{ k: "photo", slot: "photo2", at: [x + 0.008, 0, 1 - x - 0.008, 0.36] }, { k: "photo", slot: "photo2", at: [x + 0.008, 0.36, 1 - x - 0.008, 0.64], without: "photo3" }, { k: "photo", slot: "photo3", at: [x + 0.008, 0.368, 1 - x - 0.008, 0.632] }, { k: "photo", slot: "photo", at: [0, y, x, 1 - y] }, page(f, [label(), kicker(), loud(HEAD * f.k), about({ size: [38 * f.k, 24], lines: 5 }), button({ size: [31, 21] })], { pad: [f.t, 30, 20, f.s], gap: 26 * f.k }, [0, 0, x, y])]; }) },
  ...(["poster-photo", "poster-type"] as const).map((id): Layout => { const pictured = id === "poster-photo"; return {
    simple: true,
    // The code and the facts sit on one band along the bottom, big enough to read and scan from a few steps away.
    id, name: pictured ? "Photo poster" : "Words poster", ...(pictured ? { photos: ["photo"] } : {}), needs: ["link"], backgrounds: more(pictured ? ["mesh", "copier", "plain", "grain"] : [...BOLD, "echo", "mesh", "halftone", "plain", ...EXTRA]),
    ...everywhere((f) => { const low = f.id === "story" ? 300 : 44, band = f.id === "story" ? 0.33 : f.id === "square" ? 0.29 : 0.25; return [
      page(f, [label(), loud(HEAD * f.k), about({ lines: 3 }), ...(pictured ? [frame("photo", { grow: 1, min: 260 })] : [])], { pad: [f.t, f.s, 36, f.s], gap: 26 * f.k }, [0, 0, 1, 1 - band]),
      { k: "content", area: "full", node: col([push, row([
        col([text("when", [46, 28], { font: "display", weight: 700, lines: 3, leading: 1.12, tracking: -0.035, color: "onAccent" }), text("where", [32, 23], { lines: 2, color: "onAccent" }), text("price", [32, 23], { weight: 700, lines: 1, color: "onAccent" }), text("cta", [36, 24], { font: "caps", lines: 2, leading: 1.08, color: "onAccent" }), text("link", [23, 17], { lines: 3, color: "onAccent" }), fine("org", { size: [25, 19], color: "onAccent" })], { grow: 1, gap: 13, justify: "center" }),
        { k: "qr", field: "link", size: 250 },
      ], { fill: "accent", pad: [40, f.s, low, f.s], gap: 34, align: "center" })]) },
    ]; }),
  }; }),
];
export const layoutById = (id: string) => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0];

/** The cards and call to action a layout shows, so people are only asked about pieces they can see. */
export function piecesIn(layout: Layout, format: FormatId, words: Record<string, string>): PartId[] {
  const found = new Set<PartId>(), look = (n: LayoutNode): void => { const part = pieceOf(n); if (part) found.add(part); if (n.k === "col" || n.k === "row") n.children.forEach(look); };
  for (const l of layout.layersBy?.[format] ?? layout.layers) if (l.k === "content") look(l.node);
  return (["body", "when", "name", "role", "cta"] as const).filter((id) => found.has(id) && words[id === "when" ? "date" : id]?.trim());
}

/** How a layout draws a piece before anyone changes its style. */
export function usualStyle(layout: Layout, format: FormatId, part: PartId): PartStyle {
  const find = (n: LayoutNode): LayoutNode | undefined => (pieceOf(n) === part ? n : n.k === "col" || n.k === "row" ? n.children.map(find).find(Boolean) : undefined);
  const node = (layout.layersBy?.[format] ?? layout.layers).map((l) => (l.k === "content" ? find(l.node) : undefined)).find(Boolean);
  return node?.k === "text" && !node.box ? "words" : "filled";
}
