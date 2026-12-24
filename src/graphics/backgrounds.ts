import { alpha, luminance, mix } from "./palettes.ts";
import { random } from "./random.ts";
import type { Format, Palette } from "./types.ts";

export type Ctx = CanvasRenderingContext2D;
export type Background = {
  id: string;
  name: string;
  /** A picture file instead of a drawing. */
  file?: string;
  /** Colors that stay readable on the picture. Drawings work with any palette. */
  palettes?: string[];
  /** Which part of the picture to keep when it's cropped, 0 to 1 from the top. */
  keep?: number;
  paint?: (c: Ctx, f: Format, p: Palette, o: { echo: string; family: string }) => void;
};

function wash(c: Ctx, f: Format, p: Palette, top = p.bg, bottom = p.bg2) { const g = c.createLinearGradient(0, 0, f.w * 0.25, f.h); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h); }
function blob(c: Ctx, x: number, y: number, r: number, hex: string, a: number) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, alpha(hex, a)); g.addColorStop(1, alpha(hex, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
/** A shade just off the background: pattern you notice but can read over. */
const quiet = (p: Palette, share = 0.1) => mix(p.bg2, luminance(p.bg) < 0.25 ? "#ffffff" : p.ink, share);

/** Dark words need a light picture, and the other way round. */
const DARK_INK = ["sunrise", "sky", "marigold", "lime", "blush", "paper"];

export const BACKGROUNDS: Background[] = [
  { id: "plain", name: "Plain", paint: (c, f, p) => { c.fillStyle = p.bg; c.fillRect(0, 0, f.w, f.h); } },
  { id: "glow", name: "Glow", paint: (c, f, p) => { wash(c, f, p); blob(c, f.w * 0.95, f.h * 0.05, f.w * 0.85, p.bg2, 0.9); blob(c, 0, f.h, f.w * 0.95, mix(p.bg, p.pop, 0.55), 0.75); } },
  {
    id: "sunrise", name: "Sunrise", paint: (c, f, p) => {
      wash(c, f, p, p.bg2, p.bg); const y = f.h * 1.02;
      // Rings of light around a sun that's just coming up.
      for (const [i, r] of [1.02, 0.84, 0.66, 0.48].entries()) { c.fillStyle = mix(p.bg, p.pop, 0.1 + i * 0.1); c.beginPath(); c.arc(f.w / 2, y, f.w * r * 0.72, 0, Math.PI * 2); c.fill(); }
    },
  },
  {
    id: "rays", name: "Rays", paint: (c, f, p) => {
      wash(c, f, p); const n = 22, r = f.h * 1.5; c.fillStyle = quiet(p, 0.07);
      for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; c.beginPath(); c.moveTo(f.w * 0.5, f.h * 1.05); c.lineTo(f.w * 0.5 + Math.cos(a) * r, f.h * 1.05 + Math.sin(a) * r); c.lineTo(f.w * 0.5 + Math.cos(b) * r, f.h * 1.05 + Math.sin(b) * r); c.fill(); }
    },
  },
  {
    id: "hills", name: "Hills", paint: (c, f, p) => {
      wash(c, f, p, p.bg2, p.bg);
      for (let i = 0; i < 4; i++) { const top = f.h * (0.76 + i * 0.065), d = f.w * (i % 2 ? 0.25 : 0.75); c.fillStyle = mix(p.bg, p.pop, 0.14 + i * 0.13); c.beginPath(); c.moveTo(0, top + 70); c.quadraticCurveTo(d, top - 90, f.w, top + 50); c.lineTo(f.w, f.h); c.lineTo(0, f.h); c.fill(); }
    },
  },
  {
    id: "waves", name: "Waves", paint: (c, f, p) => {
      wash(c, f, p); c.lineWidth = 30; c.strokeStyle = quiet(p, 0.08);
      for (let y = -40; y < f.h + 120; y += 96) { c.beginPath(); for (let x = -20; x <= f.w + 20; x += 12) c.lineTo(x, y + Math.sin(x / 118) * 24); c.stroke(); }
    },
  },
  {
    id: "ruled", name: "Notebook", paint: (c, f, p) => {
      c.fillStyle = p.bg2; c.fillRect(0, 0, f.w, f.h); c.fillStyle = quiet(p, 0.14); for (let y = 118; y < f.h; y += 62) c.fillRect(0, y, f.w, 3);
      c.fillStyle = alpha(p.pop, 0.75); c.fillRect(44, 0, 4, f.h);
    },
  },
  { id: "dots", name: "Dots", paint: (c, f, p) => { wash(c, f, p); c.fillStyle = quiet(p, 0.13); for (let y = 27, r = 0; y < f.h; y += 54, r++) for (let x = r % 2 ? 54 : 27; x < f.w; x += 54) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); } } },
  {
    id: "squiggle", name: "Squiggles", paint: (c, f, p) => {
      wash(c, f, p); const next = random("squiggle"); c.strokeStyle = quiet(p, 0.1); c.lineWidth = 17; c.lineCap = "round"; c.lineJoin = "round";
      for (let y = 40; y < f.h + 80; y += 128) for (let x = 40; x < f.w + 80; x += 132) {
        c.save(); c.translate(x + next() * 40 - 20, y + next() * 40 - 20); c.rotate(next() * Math.PI * 2); const s = 25 + next() * 11;
        c.beginPath(); c.moveTo(-s * 1.4, 0); c.bezierCurveTo(-s, -s * 1.7, -s * 0.1, -s * 1.1, 0, 0); c.bezierCurveTo(s * 0.1, s * 1.1, s, s * 1.7, s * 1.4, 0); c.stroke(); c.restore();
      }
    },
  },
  {
    id: "echo", name: "Echo", paint: (c, f, p, { echo, family }) => {
      wash(c, f, p); const word = echo.toUpperCase().slice(0, 28); c.font = `800 200px ${family}`; c.textBaseline = "alphabetic";
      // The words run edge to edge, whatever their length.
      const size = Math.min(330, (200 * (f.w * 1.02)) / Math.max(1, c.measureText(word).width)), step = size * 0.86; c.font = `800 ${size}px ${family}`; c.fillStyle = quiet(p, 0.16);
      const w = c.measureText(word).width; for (let y = size * 0.78, i = 0; y < f.h + size; y += step, i++) c.fillText(word, (f.w - w) / 2, y);
    },
  },
  { id: "mountains", name: "Mountains", file: "/marketing/backgrounds/mountains.webp", palettes: ["sky"], keep: 1 },
  { id: "sky", name: "Clear sky", file: "/marketing/backgrounds/sky.webp", palettes: ["sky", "paper"] },
  { id: "sunset", name: "Sunset", file: "/marketing/backgrounds/sunset.webp", palettes: ["marigold"], keep: 1 },
  { id: "peach", name: "Peach grain", file: "/marketing/backgrounds/peach.webp", palettes: ["sunrise", "marigold"] },
  { id: "leaf", name: "Leafy squiggles", file: "/marketing/backgrounds/leaf.webp", palettes: ["lime"] },
];
/** Uploaded backgrounds are "asset:<id>:light" or "asset:<id>:dark", for how bright the picture is. */
const UPLOADED = /^asset:([\w-]+):(light|dark)$/;
export const uploaded = (id: string) => UPLOADED.exec(id)?.[1] ?? null;
export const backgroundById = (id: string): Background => {
  const up = UPLOADED.exec(id);
  if (up) return { id, name: "Your background", file: `asset:${up[1]}`, palettes: up[2] === "light" ? DARK_INK : ["midnight", "coral", "forest", "grape"] };
  return BACKGROUNDS.find((b) => b.id === id) ?? BACKGROUNDS[0];
};
export const suits = (background: Background, paletteId: string) => !background.palettes || background.palettes.includes(paletteId);
