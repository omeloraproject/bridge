import { blob, quiet, wash, type Ctx } from "./draw.ts";
import { alpha, isDark, mix, palette, paletteParts, swatch } from "./palettes.ts";
import { random } from "./random.ts";
import { blossom, clouds, globe, heart, leaves, moon, oval, rainbow, savanna, sprout, waves } from "./scenes.ts";
import { bars, blocks, contour, copier, cutouts, dots, echo, halo, mesh, pane, sheets, sweep } from "./textures.ts";
import { joined } from "./partners.ts";
import * as places from "./places.ts";
import * as simple from "./simple.ts";
import * as made from "./treatments.ts";
import type { Format, Palette } from "./types.ts";

export type { Ctx } from "./draw.ts";
export const SETS = [{ id: "simple", name: "Simple and matte" }, { id: "bold", name: "Bright and bold" }, { id: "places", name: "Places and nature" }, { id: "light", name: "Light, paper and words" }] as const;
export type BackgroundSet = (typeof SETS)[number]["id"];
export type Background = {
  id: string;
  name: string;
  /** A picture file instead of a drawing. */
  file?: string;
  /** Which words stay readable on it. Drawings without this work with any palette. */
  words?: "white" | "dark";
  /** Its own colors, whatever the palette. These are the Sunrise backgrounds it goes with. */
  home?: string[];
  /** Film grain, 0 to 1. */
  grain?: number;
  /** Shares of the height to keep words out of, for backgrounds with something along an edge. */
  room?: { top?: number; bottom?: number };
  /** An older drawing. Posts already made with it still open, but it isn't offered for new ones. */
  retired?: boolean;
  /** Used for automatic looks. */
  simple?: boolean;
  /** Which set it belongs to in the Studio. */
  set?: BackgroundSet;
  /** Puts the words in the middle, with a white headline. */
  centered?: boolean;
  /** Which part of the picture to keep when it's cropped, 0 to 1 from the top. */
  keep?: number;
  paint?: (c: Ctx, f: Format, p: Palette, o: { echo: string; family: string; symbol: number; below: number; scale: number }) => void;
};

const fill = (c: Ctx, f: Format, hex: string) => { c.fillStyle = hex; c.fillRect(0, 0, f.w, f.h); };
/** Where the fade starts, as a share of the height. Words without a card end above it. */
export const FADES = 0.5;
/** Lays the background color back over a drawing behind the words, so a second color never makes them hard to read. It fades out just below them. */
const veiled = (paint: NonNullable<Background["paint"]>, strength: number): NonNullable<Background["paint"]> => (c, f, p, o) => {
  paint(c, f, p, o); if (!isDark(p)) return; const from = o.below + f.h * 0.012, end = Math.min(f.h, from + f.h * 0.13), hold = Math.min(0.97, from / end), g = c.createLinearGradient(0, 0, 0, end);
  for (const [at, a] of [[0, strength * 0.7], [hold * 0.6, strength], [hold, strength], [hold + (1 - hold) * 0.4, strength * 0.45], [1, 0]]) g.addColorStop(at, alpha(p.bg, a)); c.fillStyle = g; c.fillRect(0, 0, f.w, end);
};
const PLAIN: Background = { id: "plain", name: "Solid", simple: true, set: "simple", paint: (c, f, p) => fill(c, f, p.bg) };

export const BACKGROUNDS: Background[] = [
  PLAIN,
  // Bare shapes in flat colors. These come first, and automatic looks use only these.
  { id: "simple-sun", name: "Sun", simple: true, set: "simple", paint: simple.sun },
  { id: "simple-wave", name: "Wave", simple: true, set: "simple", paint: simple.wave },
  { id: "simple-hills", name: "Hills", simple: true, set: "simple", paint: simple.hills },
  { id: "simple-peaks", name: "Two mountains", simple: true, set: "simple", paint: simple.peaks },
  { id: "simple-houses", name: "Houses", simple: true, set: "simple", paint: simple.houses },
  { id: "simple-city", name: "City", simple: true, set: "simple", paint: simple.city },
  { id: "simple-river", name: "River", simple: true, set: "simple", paint: simple.river },
  { id: "simple-flower", name: "Flower", simple: true, set: "simple", paint: simple.flower },
  { id: "mesh", name: "Grainy light", simple: true, set: "bold", grain: 0.42, paint: veiled((c, f, p, o) => mesh(c, f, joined(p), o.below), 0.4) },
  { id: "sweep", name: "Grainy sweep", simple: true, set: "bold", grain: 0.42, paint: veiled((c, f, p) => sweep(c, f, joined(p)), 0.5) },
  { id: "halo", name: "Low light", simple: true, set: "bold", grain: 0.34, paint: veiled((c, f, p) => halo(c, f, joined(p)), 0.55) },
  { id: "light", name: "Window light", simple: true, set: "bold", grain: 0.24, paint: veiled((c, f, p) => pane(c, f, joined(p)), 0.6) },
  { id: "echo", name: "Oversized words", simple: true, set: "bold", grain: 0.22, paint: veiled((c, f, p, o) => echo(c, f, joined(p), o), 0.45) },
  { id: "copier", name: "Photocopy", simple: true, set: "bold", grain: 0.5, paint: copier },
  { id: "sheets", name: "Torn paper", simple: true, set: "bold", grain: 0.2, paint: (c, f, p, o) => sheets(c, f, joined(p, 0.9, 0.9), o.below, o.scale) },
  { id: "cutouts", name: "Cut paper", simple: true, set: "bold", grain: 0.2, paint: (c, f, p, o) => cutouts(c, f, joined(p, 0.85), o.below, o.scale) },
  { id: "blocks", name: "Geometric", grain: 0.16, paint: (c, f, p, o) => blocks(c, f, p, o.below) },
  { id: "bars", name: "Slanted bands", grain: 0.18, paint: (c, f, p, o) => bars(c, f, p, o.below) },
  { id: "contour", name: "Map lines", simple: true, set: "bold", grain: 0.2, paint: veiled((c, f, p) => contour(c, f, joined(p)), 0.4) },
  { id: "halftone", name: "Printed dots", simple: true, set: "bold", paint: (c, f, p, o) => dots(c, f, joined(p, 0.9), o.below) },
  // The rest of the "Bright and bold" collection.
  { id: "arcs", name: "Wide arcs", grain: 0.12, paint: made.arcs },
  { id: "strokes", name: "Brush marks", simple: true, set: "bold", grain: 0.12, paint: made.strokes },
  { id: "tiles", name: "Small tiles", paint: made.tiles },
  // The second collection.
  { id: "petals", name: "Big petals", simple: true, set: "places", grain: 0.16, paint: veiled(made.petals, 0.3) },
  { id: "blooms", name: "Layered blooms", simple: true, set: "places", grain: 0.16, paint: veiled(made.blooms, 0.6) },
  { id: "ripples", name: "Wavy lines", simple: true, set: "places", grain: 0.12, paint: veiled(made.ripples, 0.2) },
  { id: "terrain", name: "Terrain", simple: true, set: "places", grain: 0.14, paint: veiled(made.terrain, 0.3) },
  { id: "checks", name: "Checkerboard", grain: 0.14, paint: made.checks },
  { id: "warp", name: "Bent checkerboard", grain: 0.14, paint: made.warp },
  { id: "grid", name: "Bent grid", grain: 0.14, paint: made.grid },
  { id: "rays", name: "Soft rays", simple: true, set: "light", grain: 0.2, paint: veiled(made.rays, 0.6) },
  { id: "repeat", name: "Packed words", simple: true, set: "light", grain: 0.12, paint: made.repeat },
  { id: "sideways", name: "Sideways words", simple: true, set: "light", grain: 0.12, paint: made.sideways },
  { id: "dawn", name: "Grainy color mix", simple: true, set: "light", grain: 0.5, paint: veiled(made.dawn, 0.3) },
  { id: "folds", name: "Soft folds", simple: true, set: "light", grain: 0.26, paint: veiled(made.folds, 0.5) },
  { id: "leak", name: "Light leak", simple: true, set: "light", grain: 0.34, paint: veiled(made.leak, 0.35) },
  { id: "motion", name: "Passing lights", simple: true, set: "light", grain: 0.22, paint: veiled(made.motion, 0.35) },
  // Places and nature.
  { id: "horizon", name: "Sun on the water", simple: true, set: "places", grain: 0.2, paint: veiled(places.horizon, 0.3) },
  { id: "swell", name: "Breaking wave", simple: true, set: "places", grain: 0.18, paint: veiled(places.swell, 0.3) },
  { id: "ridges", name: "Mountain ridges", simple: true, set: "places", grain: 0.24, paint: veiled(places.ridges, 0.3) },
  { id: "rooftops", name: "Hillside city", simple: true, set: "places", grain: 0.14, paint: veiled(places.rooftops, 0.3) },
  { id: "skyline", name: "City at dusk", simple: true, set: "places", grain: 0.16, paint: veiled(places.skyline, 0.3) },
  { id: "river", name: "Winding river", simple: true, set: "places", grain: 0.18, paint: veiled(places.river, 0.5) },
  { id: "riso", name: "Two-ink print", simple: true, set: "light", grain: 0.36, paint: made.riso },
  { id: "strata", name: "Paper layers", simple: true, set: "light", grain: 0.2, paint: made.strata },
  // Plain shapes. Older posts still open with them, but places took their spot.
  { id: "offset", name: "Uneven shapes", retired: true, grain: 0.12, paint: made.offset },
  { id: "stairs", name: "Climbing blocks", retired: true, grain: 0.12, paint: made.stairs },
  { id: "overlap", name: "Colored film", retired: true, grain: 0.16, paint: made.overlap },
  { id: "lenses", name: "Crossing circles", retired: true, grain: 0.14, paint: made.lenses },
  {
    // Bright where the words are, and pale by the bottom, where the photo is.
    id: "fade", name: "Fresh fade", paint: (c, f, p, o) => {
      const g = c.createLinearGradient(0, 0, 0, f.h), end = mix(p.bg, "#ffffff", isDark(p) ? 0.72 : 0.5); g.addColorStop(0, p.bg); g.addColorStop(Math.min(0.92, Math.max(FADES, o.below / f.h + 0.02)), p.bg); g.addColorStop(1, end); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h);
    },
  },
  {
    id: "grain", name: "Grainy fade", grain: 0.17, paint: (c, f, p) => {
      wash(c, f, p, p.bg, isDark(p) ? p.bg2 : mix(p.bg, "#ffffff", 0.5)); blob(c, f.w * 1.02, f.h * 0.98, f.w * 1.05, isDark(p) ? mix(p.bg2, "#111111", 0.22) : mix(p.bg, p.pop, 0.22), 0.85);
    },
  },
  {
    // From the "Fundraise with your club" button: an early sun over golden hills, with a sky deep enough for white words.
    id: "sunny", name: "Early sun", retired: true, words: "white", home: ["apricot"], paint: (c, f) => {
      const g = c.createLinearGradient(0, 0, 0, f.h); g.addColorStop(0, "#ff862e"); g.addColorStop(0.4, "#ff9238"); g.addColorStop(0.75, "#ffc766"); g.addColorStop(1, "#ffe39a"); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h);
      const x = f.w * 0.83, y = f.h * 0.56, r = f.w * 0.15; for (const [k, hex, a] of [[2.24, "#ffd35c", 0.35], [1.53, "#ffdb66", 0.5], [1, "#ffe680", 1]] as const) oval(c, x, y, r * k, r * k, alpha(hex, a));
      oval(c, f.w * 0.3, f.h * 1.1, f.w * 0.95, f.h * 0.36, "#ffe7a3"); oval(c, f.w * 0.92, f.h * 1.12, f.w * 0.82, f.h * 0.32, "#ffd97a");
    },
  },
  // Our first drawings, one symbol each.
  ...([["clouds", "Clouds", "soft-blue", clouds], ["moon", "Moon and stars", "dusk", moon], ["waves", "Paper boat", "lagoon", waves], ["globe", "Globe", "cobalt", globe], ["heart", "Heart", "coral", heart], ["blossom", "Flowers", "rose", blossom], ["rainbow", "Rainbow", "brick", rainbow], ["savanna", "Savanna", "terracotta", savanna], ["sprout", "Sprout", "olive", sprout], ["leaves", "Leaves", "ochre", leaves]] as const)
    .map(([id, name, home, paint]): Background => ({ id, name, retired: true, words: "white", home: [home], paint: (c, f, _, o) => paint(c, f, o.symbol) })),
  // Our own snow painting from the Holiday Service Challenge. Headlines on it are white and centered, as in the original post.
  { id: "snowy", name: "Snow day", file: "/marketing/backgrounds/winter.webp", words: "white", home: ["soft-blue"], keep: 1, centered: true },
  {
    id: "squiggle", name: "Squiggles", retired: true, paint: (c, f, p) => {
      wash(c, f, p); const next = random("squiggle"); c.strokeStyle = quiet(p, 0.1); c.lineWidth = 17; c.lineCap = "round"; c.lineJoin = "round";
      for (let y = 40; y < f.h + 80; y += 128) for (let x = 40; x < f.w + 80; x += 132) {
        c.save(); c.translate(x + next() * 40 - 20, y + next() * 40 - 20); c.rotate(next() * Math.PI * 2); const s = 25 + next() * 11;
        c.beginPath(); c.moveTo(-s * 1.4, 0); c.bezierCurveTo(-s, -s * 1.7, -s * 0.1, -s * 1.1, 0, 0); c.bezierCurveTo(s * 0.1, s * 1.1, s, s * 1.7, s * 1.4, 0); c.stroke(); c.restore();
      }
    },
  },
  {
    id: "strip", name: "Color strip", retired: true, room: { bottom: 0.045 }, paint: (c, f, p) => { fill(c, f, p.bg); const tones = ["#ffc800", "#ff4da7", "#0094ff", "#9be800", "#fb6400", "#a855ff"], w = f.w / 6; for (const [i, tone] of tones.entries()) { c.fillStyle = tone; c.fillRect(i * w, f.h - 32, w + 1, 32); } },
  },
  { id: "sky", name: "Clear sky", file: "/marketing/backgrounds/sky.webp", words: "dark" },
  { id: "peach", name: "Peach grain", file: "/marketing/backgrounds/peach.webp", words: "dark" },
  { id: "leaf", name: "Leafy squiggles", file: "/marketing/backgrounds/leaf.webp", words: "dark" },
  { id: "sunset", name: "Sunset", file: "/marketing/backgrounds/sunset.webp", words: "dark", keep: 1 },
  { id: "mountains", name: "Mountains", retired: true, file: "/marketing/backgrounds/mountains.webp", words: "dark", keep: 1 },
];
/** Uploaded backgrounds are "asset:<id>:light" or "asset:<id>:dark", for how bright the picture is. */
const UPLOADED = /^asset:([\w-]+):(light|dark)$/;
export const uploaded = (id: string) => UPLOADED.exec(id)?.[1] ?? null;
export const backgroundById = (id: string): Background => {
  const up = UPLOADED.exec(id);
  if (up) return { id, name: "Your background", file: `asset:${up[1]}`, words: up[2] === "light" ? "dark" : "white" };
  return BACKGROUNDS.find((b) => b.id === id) ?? PLAIN;
};
/** Whether a palette goes with a background: the words are readable, and the colors belong together. */
export const suits = (b: Background, paletteId: string) => (!b.words || isDark(palette(paletteId)) === (b.words === "white")) && (!b.home || b.home.includes(paletteParts(paletteId).bg));
export const homeColor = (b: Background) => (b.home && swatch(b.home[0]) ? b.home[0] : null);
