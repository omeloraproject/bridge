import { isDark, palette, paletteParts, swatch } from "./palettes.ts";
import * as simple from "./simple.ts";
import type { Ctx } from "./draw.ts";
import type { Format, Palette } from "./types.ts";

export type { Ctx } from "./draw.ts";
export type Background = {
  id: string;
  name: string;
  /** A picture file instead of a drawing. */
  file?: string;
  /** Which words stay readable on it. Drawings work with any palette. */
  words?: "white" | "dark";
  /** Its own colors, whatever the palette. These are the Sunrise backgrounds it goes with. */
  home?: string[];
  /** Posts already made with it still open, but it isn't offered for new ones. */
  retired?: boolean;
  /** One of our drawings: one idea in flat colors. */
  simple?: boolean;
  /** Puts the words in the middle, with a white headline. */
  centered?: boolean;
  /** Which part of the picture to keep when it's cropped, 0 to 1 from the top. */
  keep?: number;
  /** `below` is where the words end, and `symbol` is how far down a drawing should start. */
  paint?: (c: Ctx, f: Format, p: Palette, o: { symbol: number; below: number }) => void;
};

const PLAIN: Background = { id: "plain", name: "Solid", simple: true, paint: (c, f, p) => { c.fillStyle = p.bg; c.fillRect(0, 0, f.w, f.h); } };

export const BACKGROUNDS: Background[] = [
  PLAIN,
  { id: "simple-sun", name: "Sun", simple: true, paint: simple.sun },
  { id: "simple-wave", name: "Wave", simple: true, paint: simple.wave },
  { id: "simple-hills", name: "Hills", simple: true, paint: simple.hills },
  { id: "simple-peaks", name: "Two mountains", simple: true, paint: simple.peaks },
  { id: "simple-houses", name: "Houses", simple: true, paint: simple.houses },
  { id: "simple-city", name: "City", simple: true, paint: simple.city },
  { id: "simple-river", name: "River", simple: true, paint: simple.river },
  // Pictures, not drawings. They're kept so older posts still look the way they did. The first is our own snow painting from the Holiday Service Challenge, with a white, centered headline as in the original post.
  { id: "snowy", name: "Snow day", retired: true, file: "/marketing/backgrounds/winter.webp", words: "white", home: ["soft-blue"], keep: 1, centered: true },
  { id: "sky", name: "Clear sky", retired: true, file: "/marketing/backgrounds/sky.webp", words: "dark" },
  { id: "peach", name: "Peach grain", retired: true, file: "/marketing/backgrounds/peach.webp", words: "dark" },
  { id: "leaf", name: "Leafy squiggles", retired: true, file: "/marketing/backgrounds/leaf.webp", words: "dark" },
  { id: "sunset", name: "Sunset", retired: true, file: "/marketing/backgrounds/sunset.webp", words: "dark", keep: 1 },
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
