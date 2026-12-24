import type { BoxNode, Layout, LayoutNode, PhotoNode, TextNode, Token } from "./types.ts";

/* Short ways to write common boxes. The result is plain data. */
const headline = (o: Partial<TextNode> = {}): TextNode => ({ k: "text", field: "title", font: "display", weight: 800, size: [190, 50], lines: 6, ...o });
const body = (o: Partial<TextNode> = {}): TextNode => ({ k: "text", field: "body", font: "text", weight: 400, size: [38, 27], lines: 7, color: "soft", ...o });
const tag = (field: string, o: Partial<TextNode> = {}): TextNode => ({ k: "text", field, font: "display", weight: 600, size: [30, 24], lines: 1, tracking: -0.02, box: { line: "ink", x: 0.75, y: 0.52, radius: 1 }, ...o });
const button = (o: Partial<TextNode> = {}): TextNode => ({ k: "text", field: "cta", font: "display", weight: 700, size: [38, 27], lines: 2, leading: 1.18, color: "onAccent", tracking: -0.02, box: { fill: "accent", x: 0.85, y: 0.62, radius: 0.55 }, ...o });
const small = (field: string, o: Partial<TextNode> = {}): TextNode => ({ k: "text", field, font: "text", weight: 600, size: [32, 25], lines: 2, leading: 1.25, ...o });
const col = (children: LayoutNode[], o: Partial<BoxNode> = {}): BoxNode => ({ k: "col", children, ...o });
const row = (children: LayoutNode[], o: Partial<BoxNode> = {}): BoxNode => ({ k: "row", children, ...o });
const photo = (o: Partial<PhotoNode> = {}): PhotoNode => ({ k: "photo", slot: "photo", shape: "rect", ...o });
const push: LayoutNode = { k: "space", grow: 1 };
const brand = (color: Token = "ink"): TextNode => ({ k: "text", field: "_brand", font: "display", weight: 700, size: [30, 24], lines: 1, color });
/** Who and when, on one line each. */
const facts = (color: Token = "ink"): LayoutNode => col([small("org", { color }), small("when", { color }), small("where", { color })], { gap: 14 });
/** Location and date, small and white, in the top corner of a real photo. */
const stamp: LayoutNode = col([small("where", { color: "white", weight: 700, size: [34, 28] }), small("when", { color: "white", weight: 500, size: [30, 25] })], { gap: 12 });
const date: LayoutNode = col([
  { k: "text", field: "month", font: "display", weight: 700, size: [34, 24], lines: 1, color: "onAccent", align: "center" },
  { k: "text", field: "day", font: "display", weight: 800, size: [118, 60], lines: 1, color: "onAccent", align: "center" },
], { fill: "accent", radius: 30, pad: [34, 30, 36, 30], gap: 20, w: 0.27, align: "center", justify: "center" });
const scan = (color: Token = "onAccent"): LayoutNode => col([button({ box: undefined, color, size: [60, 34], lines: 2, leading: 1.1 }), small("link", { color, size: [28, 20], weight: 500, lines: 3 }), small("org", { color, size: [30, 22], weight: 700 })], { gap: 22, grow: 1, justify: "center" });
/** What someone walking past a poster needs, big enough to read from a few steps away. */
const poster: LayoutNode = col([small("when", { font: "display", weight: 700, size: [48, 30] }), row([small("where", { size: [38, 27], grow: 1 }), { ...tag("price", { size: [38, 27], weight: 700 }) }], { gap: 28, align: "center" })], { gap: 20 });
/** Name on a banner over the bottom of a portrait, with the role tucked under it. */
const banner = (k: number, min: number): LayoutNode => col([
  photo({ shape: "arch", stand: true, grow: 1, min }),
  { k: "text", field: "name", font: "display", weight: 800, size: [104 * k, 48], lines: 2, color: "onAccent", tilt: -2, box: { fill: "accent", x: 0.42, y: 0.34, radius: 0.22 } },
  { k: "text", field: "role", font: "display", weight: 600, size: [42 * k, 28], lines: 2, leading: 1.15, color: "paperInk", tilt: -2, box: { fill: "paper", x: 0.7, y: 0.5, radius: 0.4 } },
], { align: "center", gap: -26, grow: 1 });

const FLAT = ["plain", "glow", "ruled", "dots", "squiggle"], SCENIC = ["sunrise", "hills", "rays", "waves"], PICTURES = ["mountains", "sky", "sunset", "leaf", "peach"];
const DOODLES = ["sun", "school", "sparks", "flowers"];

export const LAYOUTS: Layout[] = [
  {
    id: "big-type", name: "Big type", backgrounds: [...FLAT, ...SCENIC, "sky"], decor: DOODLES,
    spots: [{ x: 0.93, y: 0.93, size: 0.34 }],
    layers: [{ k: "content", node: col([tag("label"), headline(), body(), push, small("org"), row([button(), push, brand()], { align: "end", gap: 24 })], { gap: 44 }) }],
    layersBy: { story: [{ k: "content", node: col([tag("label"), headline({ size: [200, 60] }), body({ size: [44, 30] }), facts(), push, button({ size: [46, 30] }), brand()], { gap: 54 }) }] },
  },
  {
    id: "centered", name: "Centered", backgrounds: [...FLAT, "rays", "sunrise", "waves", "sky"], decor: DOODLES,
    spots: [{ x: 0.06, y: 0.08, size: 0.26, turn: -14 }, { x: 0.95, y: 0.93, size: 0.26, turn: 12 }],
    layers: [{ k: "content", node: col([tag("label"), headline({ size: [138, 50] }), body(), small("org"), button({ tilt: -2 }), brand()], { gap: 46, align: "center", justify: "center" }) }],
  },
  {
    id: "photo-top", name: "Photo above", photos: ["photo"], backgrounds: ["plain", "glow", "dots", "ruled"], decor: [],
    layers: [{ k: "content", area: "full", node: col([photo({ shape: "hill", grow: 1, min: 420 }), col([tag("label"), headline({ size: [108, 46], lines: 4 }), body({ size: [34, 26], lines: 4 }), row([button({ size: [34, 26] }), push, brand()], { align: "center" })], { pad: [26, 84, 84, 84], gap: 30 })]) }],
    layersBy: { story: [{ k: "content", area: "full", node: col([photo({ shape: "hill", grow: 1, min: 700 }), col([tag("label"), headline({ size: [124, 50], lines: 5 }), body({ size: [40, 28] }), button()], { pad: [30, 84, 330, 84], gap: 38 })]) }] },
  },
  {
    id: "side-photo", name: "Photo beside", photos: ["photo"], formats: ["portrait", "square"], backgrounds: FLAT, decor: [],
    layers: [{ k: "content", area: "full", node: row([
      col([tag("label"), headline({ size: [96, 44], lines: 8 }), body({ size: [32, 25], lines: 10 }), push, small("org"), button({ size: [32, 25], lines: 3 })], { w: 0.53, pad: [88, 34, 84, 84], gap: 34 }),
      photo({ shape: "arch", grow: 1, stand: false }),
    ], { gap: 20, pad: [84, 0, 0, 0] }) }],
  },
  {
    id: "editorial", name: "Photo with story text", photos: ["photo"], backgrounds: [], decor: [],
    layers: [{ k: "backdrop", slot: "photo", shade: "both" }, { k: "content", node: col([stamp, push, tag("label", { color: "white", box: { line: "white", x: 0.75, y: 0.52, radius: 1 } }), headline({ font: "serif", weight: 400, size: [112, 48], lines: 5, color: "white", mark: "underline" }), body({ color: "white", size: [34, 27], lines: 4 }), small("org", { color: "white", weight: 500, size: [28, 24] }), small("cta", { color: "white", weight: 700 })], { gap: 32 }) }],
  },
  {
    id: "clean", name: "Just the photo", photos: ["photo"], backgrounds: [], decor: [],
    layers: [{ k: "backdrop", slot: "photo", shade: "top", strength: 0.62 }, { k: "content", node: col([stamp]) }],
  },
  {
    id: "snapshots", name: "Snapshots", photos: ["photo"], extras: ["photo2", "photo3"], backgrounds: [...FLAT, "sunrise"], decor: DOODLES,
    spots: [{ x: 0.94, y: 0.92, size: 0.24, turn: 8 }],
    layers: [{ k: "content", node: col([
      row([photo({ grow: 1.25, print: true, tilt: -2.5 }), col([photo({ slot: "photo2", grow: 1, min: 200, print: true, tilt: 3 }), photo({ slot: "photo3", grow: 1, min: 200, print: true, tilt: -2 })], { grow: 1, gap: 30 })], { grow: 1, min: 430, gap: 30 }),
      col([tag("label"), headline({ size: [94, 44], lines: 3 }), body({ size: [33, 26], lines: 3 }), small("org")], { gap: 28 }),
    ], { gap: 52 }) }],
  },
  {
    id: "welcome", name: "Portrait", photos: ["photo"], backgrounds: ["echo", "plain", "glow", "rays", "sunrise", "dots"], decor: [],
    layers: [{ k: "content", area: "full", node: col([tag("label", { size: [36, 26] }), banner(1, 420), body({ size: [32, 26], lines: 3, align: "center" })], { align: "center", gap: 30, pad: [72, 84, 72, 84] }) }],
    layersBy: { story: [{ k: "content", area: "full", node: col([tag("label", { size: [42, 28] }), banner(1.18, 640), body({ size: [38, 28], lines: 4, align: "center" })], { align: "center", gap: 40, pad: [270, 84, 340, 84] }) }] },
  },
  {
    id: "spotlight", name: "Sun frame", photos: ["photo"], backgrounds: [...FLAT, "sunrise", "hills"], decor: [],
    layers: [{ k: "content", node: col([
      tag("label"), photo({ shape: "sun", grow: 1, min: 380 }),
      col([headline({ field: "name", size: [104, 46], lines: 2 }), small("role", { size: [36, 27] }), body({ size: [34, 26], lines: 5 }), brand()], { gap: 26, align: "center" }),
    ], { gap: 30, align: "center" }) }],
  },
  {
    id: "card", name: "Notebook page", backgrounds: [...SCENIC, ...PICTURES, "plain", "squiggle", "dots"], decor: DOODLES,
    spots: [{ x: 0.9, y: 0.92, size: 0.3, turn: 10 }],
    layers: [{ k: "content", node: col([col([
      tag("label", { color: "paperInk", box: { line: "paperInk", x: 0.75, y: 0.52, radius: 1 } }), headline({ font: "serif", weight: 400, size: [98, 44], lines: 6, color: "paperInk" }), body({ color: "paperSoft", size: [35, 26], lines: 8 }), small("org", { color: "paperInk" }), button({ size: [33, 26] }),
    ], { fill: "paper", radius: 14, pad: [96, 66, 72, 66], gap: 36, tape: true, tilt: -1.2 })], { justify: "center" }) }],
  },
  {
    id: "number", name: "Big number", needs: ["stat"], backgrounds: ["plain", "glow", "rays", "sunrise", "dots", "hills", "sky"], decor: DOODLES,
    spots: [{ x: 0.93, y: 0.08, size: 0.3, turn: 10 }],
    layers: [{ k: "content", node: col([
      tag("label"), push, { k: "text", field: "stat", font: "display", weight: 800, size: [520, 96], lines: 1, tracking: -0.065 }, headline({ size: [82, 42], lines: 4 }), body({ lines: 5 }), push, row([small("org"), push, brand()], { align: "end" }),
    ], { gap: 40 }) }],
  },
  {
    id: "number-photo", name: "Number on a photo", photos: ["photo"], needs: ["stat"], backgrounds: [], decor: [],
    layers: [{ k: "backdrop", slot: "photo", shade: "both", strength: 0.9 }, { k: "content", node: col([stamp, push, { k: "text", field: "stat", font: "display", weight: 800, size: [330, 90], lines: 1, tracking: -0.065, color: "white" }, headline({ size: [68, 40], lines: 4, color: "white", mark: "underline" }), body({ color: "white", size: [33, 26], lines: 3 })], { gap: 32 }) }],
  },
  {
    id: "event", name: "Date and time", needs: ["day"], extras: ["photo"], backgrounds: [...FLAT, "sunrise", "rays", "waves", "sky"], decor: [],
    layers: [{ k: "content", node: col([
      tag("label"), headline({ size: [122, 48], lines: 5 }), body({ size: [34, 26], lines: 4 }), push,
      row([photo({ shape: "sun", w: 0.34, ratio: 1 }), col([small("name", { font: "display", weight: 700, size: [46, 30] }), small("role", { weight: 500, size: [31, 25], color: "soft", lines: 3 })], { grow: 1, gap: 16, justify: "center" })], { gap: 32, align: "center" }),
      row([date, col([small("time", { font: "display", weight: 700, size: [42, 28] }), small("where", { weight: 500 }), button({ size: [32, 25] })], { grow: 1, gap: 22, justify: "center" })], { gap: 34 }),
    ], { gap: 40 }) }],
  },
  {
    id: "partners", name: "Two names", extras: ["logo"], backgrounds: [...FLAT, "sunrise", "waves", "rays", "sky"], decor: DOODLES,
    spots: [{ x: 0.95, y: 0.07, size: 0.28, turn: 12 }],
    layers: [{ k: "content", node: col([tag("label"), headline({ size: [128, 50], lines: 5 }), body({ lines: 6 }), push, row([photo({ slot: "logo", shape: "logo" }), col([small("org", { font: "display", weight: 700, size: [44, 28] }), small("where", { weight: 500, color: "soft" })], { grow: 1, gap: 14, justify: "center" })], { gap: 32, align: "center" }), button()], { gap: 42 }) }],
  },
  {
    id: "cover", name: "Cover", photos: ["photo"], formats: ["story", "portrait"], backgrounds: [], decor: [],
    layers: [{ k: "backdrop", slot: "photo", shade: "all", strength: 0.5 }, { k: "content", node: col([tag("label", { color: "onAccent", size: [38, 28], box: { fill: "accent", x: 0.7, y: 0.5, radius: 0.4 }, tilt: -2 }), headline({ size: [150, 62], lines: 5, color: "white" }), body({ color: "white", size: [42, 30], weight: 600, lines: 3 })], { gap: 44, align: "center", justify: "center" }) }],
  },
  {
    id: "poster-photo", name: "Photo poster", photos: ["photo"], needs: ["link"], backgrounds: ["plain", "glow", "dots", "ruled"], decor: [],
    layers: [{ k: "content", area: "full", node: col([
      photo({ shape: "hill", grow: 1, min: 280 }), col([headline({ size: [112, 46], lines: 4 }), body({ size: [32, 25], lines: 3 }), poster], { pad: [18, 76, 44, 76], gap: 34 }),
      row([scan(), { k: "qr", field: "link", size: 250 }], { fill: "accent", pad: [38, 76, 42, 76], gap: 36 }),
    ]) }],
    layersBy: { story: [{ k: "content", area: "full", node: col([
      photo({ shape: "hill", grow: 1, min: 520 }), col([headline({ size: [128, 52], lines: 4 }), body({ size: [38, 27], lines: 4 }), poster], { pad: [24, 84, 48, 84], gap: 32 }),
      row([scan(), { k: "qr", field: "link", size: 270 }], { fill: "accent", pad: [44, 84, 290, 84], gap: 36 }),
    ]) }] },
  },
  {
    id: "poster-type", name: "Type poster", needs: ["link"], backgrounds: ["plain", "glow", "sunrise", "rays", "dots", "squiggle", "ruled"], decor: ["sun", "sparks", "flowers"],
    spots: [{ x: 0.94, y: 0.06, size: 0.3, turn: 10 }],
    layers: [{ k: "content", node: col([tag("label"), headline({ size: [210, 54], lines: 5 }), body({ size: [42, 27], lines: 4 }), push, poster, row([scan(), { k: "qr", field: "link", size: 230 }], { fill: "accent", radius: 34, pad: 34, gap: 32 })], { gap: 38 }) }],
  },
];
export const layoutById = (id: string) => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0];
