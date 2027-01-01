import { blob, type Ctx } from "./draw.ts";
import { alpha, isDark, mix } from "./palettes.ts";
import { partners } from "./partners.ts";
import { random } from "./random.ts";
import type { Format, Palette } from "./types.ts";

/* Places and nature, drawn as quiet silhouettes. The color behind the words turns into two or three others below them. No faces, no outlines, nothing cute. */

type Room = { below: number };
type Paint = (c: Ctx, f: Format, p: Palette, o: Room) => void;
/** Steps from the background color toward its shadow (`lo`) or its light (`hi`), and the colors it is paired with. */
const steps = (p: Palette) => { const dark = isDark(p); return { dark, lo: (k: number) => mix(p.bg, p.deep, k), hi: (k: number) => mix(p.bg, p.glow, k), ...partners(p) }; };
/** The sky: the background color behind the words, and lighter toward the horizon. */
function sky(c: Ctx, f: Format, p: Palette, below: number, horizon: number, end: string) { const g = c.createLinearGradient(0, 0, 0, horizon); g.addColorStop(0, p.bg); g.addColorStop(Math.min(0.92, below / horizon), p.bg); g.addColorStop(1, end); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h); }
/** Fills everything under a line that runs across the graphic. */
function land(c: Ctx, f: Format, y: (x: number) => number, fill: string | CanvasGradient, step = 6) { c.fillStyle = fill; c.beginPath(); c.moveTo(-10, f.h + 10); for (let x = -10; x <= f.w + 10; x += step) c.lineTo(x, y(x)); c.lineTo(f.w + 10, f.h + 10); c.closePath(); c.fill(); }
const across = (c: Ctx, top: number, bottom: number, a: string, b: string) => { const g = c.createLinearGradient(0, top, 0, bottom); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
/** A soft lens of light or cloud, thin at both ends. */
function sliver(c: Ctx, x: number, y: number, w: number, h: number, fill: string) { c.fillStyle = fill; c.beginPath(); c.moveTo(x - w / 2, y); c.quadraticCurveTo(x, y - h, x + w / 2, y); c.quadraticCurveTo(x, y + h, x - w / 2, y); c.fill(); }
/** Smooth up-and-down, about -1 to 1. */
function rolling(seed: string, waves = 4) { const next = random(seed), list = Array.from({ length: waves }, (_, i) => ({ f: (i + 1) * (0.8 + next() * 0.5), a: 1 / (i + 1) ** 1.25, at: next() * 6.28 })), whole = list.reduce((s, w) => s + w.a, 0); return (t: number) => list.reduce((s, w) => s + w.a * Math.sin(t * w.f + w.at), 0) / whole; }

/** The sun meeting the water, with its light broken up on the waves. */
export const horizon: Paint = (c, f, p, o) => {
  const { sky: air, land: sea, deep, spark } = steps(p), y = Math.max(f.h * 0.71, o.below + f.h * 0.2), r = Math.min(f.w * 0.25, y - o.below - f.h * 0.03), x = f.w * 0.64, sun = spark, next = random("light on water");
  sky(c, f, p, o.below, y, air); blob(c, x, y, f.w * 0.5, sun, 0.3); c.fillStyle = across(c, y - r, y, mix(sun, "#ffffff", 0.3), sun); c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.fill();
  for (const [dx, up, w] of [[-0.5, 0.52, 0.62], [0.24, 0.3, 0.5], [-0.24, 0.13, 0.7]]) sliver(c, x + dx * f.w * 0.5, y - r * up, f.w * w, f.h * 0.007, mix(air, p.bg, 0.45));
  for (let i = 0; i < 6; i++) { const top = y + (f.h - y) * (i / 6) ** 1.3, wave = rolling(`sea${i}`, 3); land(c, f, (v) => top + (i ? wave(v / 190) * (3 + i * 4) : 0), across(c, top, f.h, mix(sea, deep, i * 0.12), mix(sea, deep, 0.4 + i * 0.12))); }
  for (let i = 0; i < 26; i++) { const t = (i + 0.4) / 26, at = y + 7 + (f.h - y) * t ** 1.25, w = r * (1.85 - t * 0.7) * (0.35 + next() * 0.65); sliver(c, x + (next() - 0.5) * r * (0.35 + t * 0.9), at, w, 3 + t * 9, alpha(sun, 0.92 - t * 0.5)); }
};
/** One big wave about to break, with the sea behind it. */
export const swell: Paint = (c, f, p, o) => {
  const { sky: air, land: sea, deep } = steps(p), top = Math.max(f.h * 0.43, o.below + f.h * 0.06), h = f.h - top, foam = mix(air, "#ffffff", 0.72); sky(c, f, p, o.below, top + h * 0.75, air);
  for (let i = 0; i < 3; i++) { const y = top + h * (0.4 + i * 0.13); land(c, f, (x) => y + (Math.abs(Math.sin(x / (150 + i * 34) + i * 1.3)) - 0.5) * h * 0.07, mix(p.bg, sea, 0.42 + i * 0.2)); }
  // The wave, as shares of the lower part. `k` shrinks it toward its foot, for the lines inside it.
  const wave = (k: number) => { const X = (x: number) => f.w * (-0.06 + (x + 0.06) * (0.35 + 0.65 * k)) - 4, Y = (y: number) => top + h * (1.12 - (1.12 - y) * k); c.beginPath(); c.moveTo(X(-0.1), f.h + 40); c.lineTo(X(-0.1), Y(0.5)); c.bezierCurveTo(X(0.1), Y(0.46), X(0.2), Y(0.05), X(0.52), Y(0.01)); c.bezierCurveTo(X(0.74), Y(-0.02), X(0.9), Y(0.14), X(0.86), Y(0.38)); c.bezierCurveTo(X(0.8), Y(0.27), X(0.7), Y(0.27), X(0.62), Y(0.36)); c.bezierCurveTo(X(0.5), Y(0.5), X(0.56), Y(0.7), X(0.76), Y(0.78)); c.bezierCurveTo(X(0.9), Y(0.83), X(1.05), Y(0.8), X(1.25), Y(0.7)); c.lineTo(X(1.2), f.h + 40); c.closePath(); };
  wave(1); c.fillStyle = sea; c.fill(); c.save(); c.clip(); c.fillStyle = foam; c.fillRect(0, 0, f.w, top + h * 0.42); for (const [i, k] of [0.965, 0.87, 0.77, 0.66, 0.54, 0.41].entries()) { wave(k); c.fillStyle = [sea, mix(sea, p.bg, 0.55), mix(sea, deep, 0.4), mix(sea, p.bg, 0.28), mix(sea, deep, 0.7), deep][i]; c.fill(); } c.restore();
  // Spray off the lip, and the water in front.
  const next = random("spray"); c.fillStyle = foam; for (let i = 0; i < 30; i++) { const a = next(), d = 2 + next() ** 2 * 8; c.beginPath(); c.arc(f.w * (0.76 + a * 0.2), top + h * (0.02 + a * 0.3 + next() * 0.16) - h * 0.03, d, 0, 7); c.fill(); }
  land(c, f, (x) => top + h * 0.9 + (Math.abs(Math.sin(x / 175 + 0.6)) - 0.5) * h * 0.06, mix(sea, deep, 0.85));
};
/** Mountain ridges, one behind the next, fading with distance. */
export const ridges: Paint = (c, f, p, o) => {
  const { sky: air, land: hill, deep, spark } = steps(p), top = Math.max(f.h * 0.43, o.below + f.h * 0.05), h = f.h - top, tones = [mix(air, p.bg, 0.55), mix(p.bg, hill, 0.45), hill, mix(hill, deep, 0.5), deep]; sky(c, f, p, o.below, top + h * 0.3, air); blob(c, f.w * 0.72, top + h * 0.22, f.w * 0.34, spark, 0.55);
  for (let i = 0; i < 5; i++) {
    // Peaks come from splitting a line in half again and again, each time by less.
    const next = random(`ridge${i}`); let line = [0.4 + next() * 0.4, next() * 0.5, 0.7 + next() * 0.3, next() * 0.45, 0.4 + next() * 0.6]; for (let k = 0, rough = 0.32; k < 6; k++, rough *= 0.5) line = line.flatMap((v, j) => (j ? [(line[j - 1] + v) / 2 + (next() - 0.5) * rough, v] : [v]));
    const y = top + h * (0.24 + i * 0.165), tall = h * (0.25 - i * 0.012), at = (x: number) => { const t = Math.min(0.9999, Math.max(0, x / f.w)) * (line.length - 1), n = Math.floor(t); return y - (line[n] + (line[n + 1] - line[n]) * (t - n)) * tall; }, hex = tones[i];
    land(c, f, at, across(c, y - tall, y + h * 0.3, hex, mix(hex, air, i < 4 ? 0.3 : 0.1)));
  }
};
/** A city spread over hills: rooftops, trees and a few lit windows. */
export const rooftops: Paint = (c, f, p, o) => {
  const { dark, sky: air, land: earth, deep, spark } = steps(p), top = Math.max(f.h * 0.47, o.below + f.h * 0.07), h = f.h - top, next = random("rooftops"); sky(c, f, p, o.below, top + h * 0.3, air);
  const far = rolling("far hill", 3); land(c, f, (x) => top + h * 0.17 + far(x / 260) * h * 0.09, mix(mix(p.bg, air, 0.35), earth, 0.35));
  for (let row = 0; row < 5; row++) {
    const hill = rolling(`hill${row}`, 2), ground = (x: number) => top + h * (0.34 + row * 0.155) + hill(x / 330) * h * 0.075, size = 26 + row * 13, near = row / 4, soil = mix(mix(p.bg, earth, 0.5), mix(earth, deep, 0.8), near), walls = [mix(air, soil, 0.42), mix(p.bg, soil, 0.45), mix(air, soil, 0.6)], roofs = [mix(p.bg, dark ? "#ffffff" : earth, dark ? 0.12 : 0.35), mix(spark, soil, 0.4), mix(p.bg, deep, dark ? 0.25 : 0.4)], leaf = mix(soil, deep, 0.55);
    for (let x = -size + next() * size; x < f.w + size;) {
      const kind = next(), w = size * (1.25 + next() * 0.9), y = ground(x + w / 2) + size * 0.5;
      if (kind < 0.26) { const r = size * (0.42 + next() * 0.3); c.fillStyle = leaf; c.fillRect(x + r - size * 0.05, y - r * 2.2, size * 0.1, r * 2.4); for (const [dx, dy, k] of [[0, -2.5, 0.92], [-0.55, -1.95, 0.72], [0.55, -1.95, 0.76]]) { c.beginPath(); c.ellipse(x + r + dx * r, y + dy * r, r * k, r * k * 0.86, 0, 0, 7); c.fill(); } x += r * 1.7; continue; }
      const floors = kind > 0.86 ? 3 + Math.floor(next() * 2) : 1, tall = size * (floors > 1 ? 0.62 * floors + 0.3 : 0.85 + next() * 0.3), wide = floors > 1 ? size * 1.05 : w, t = y - tall; c.fillStyle = walls[Math.floor(next() * 3)]; c.fillRect(x, t, wide, tall + size); c.fillStyle = roofs[Math.floor(next() * 3)];
      if (floors > 1) c.fillRect(x - size * 0.05, t - size * 0.1, wide + size * 0.1, size * 0.13); else { const eave = size * 0.12, rise = size * (0.4 + next() * 0.16), hip = next() > 0.45 ? wide * 0.22 : wide * 0.5; c.beginPath(); c.moveTo(x - eave, t + 1); c.lineTo(x + hip, t - rise); c.lineTo(x + wide - hip, t - rise); c.lineTo(x + wide + eave, t + 1); c.closePath(); c.fill(); }
      const panes = floors > 1 ? 2 : Math.max(1, Math.round(wide / size)); for (let r = 0; r < floors; r++) for (let q = 0; q < panes; q++) { c.fillStyle = next() > 0.62 ? spark : alpha(deep, 0.6); c.fillRect(x + (wide * (q + 0.5)) / panes - size * 0.1, t + size * (0.24 + r * 0.6), size * 0.2, size * 0.27); }
      x += wide + size * (0.05 + next() * 0.4);
    }
    land(c, f, (x) => ground(x) + size * 0.5, soil);
  }
};
/** Tall buildings at dusk, in three depths, with some windows lit. */
export const skyline: Paint = (c, f, p, o) => {
  const { sky: air, land: town, deep, spark } = steps(p), top = Math.max(f.h * 0.43, o.below + f.h * 0.05), h = f.h - top; sky(c, f, p, o.below, top + h * 0.7, air);
  for (const [i, hex] of [mix(mix(p.bg, air, 0.45), town, 0.22), town, mix(town, deep, 0.85)].entries()) {
    const next = random(`block${i}`);
    for (let x = -30 - next() * 50; x < f.w;) {
      const w = f.w * (0.075 + next() * 0.07 + i * 0.012), rise = 0.5 + 0.5 * Math.sin((x / f.w) * 3.4 + [0.2, 2.2, 4.1][i]), tall = h * ([0.6, 0.42, 0.2][i] + rise * [0.36, 0.26, 0.2][i] + next() * 0.08), y = f.h - tall, crown = next(); c.fillStyle = hex; c.fillRect(x, y, w + 0.6, tall + 4);
      if (crown < 0.3) { c.fillRect(x + w * 0.2, y - w * 0.22, w * 0.6, w * 0.25); c.fillRect(x + w * 0.36, y - w * 0.42, w * 0.28, w * 0.25); if (crown < 0.14) c.fillRect(x + w * 0.485, y - w * 0.95, w * 0.03, w * 0.6); } else if (crown < 0.48) { c.beginPath(); c.moveTo(x, y + 1); c.lineTo(x + w, y - w * 0.36); c.lineTo(x + w + 0.6, y + 1); c.fill(); }
      if (i) { const cols = 3 + Math.floor(next() * 2), cell = w / (cols + 0.8), high = cell * 1.35; for (let r = 0; y + high * (r + 0.7) < f.h; r++) for (let q = 0; q < cols; q++) { const lit = next(); if (lit < 0.34) continue; c.fillStyle = lit > 0.84 ? spark : alpha(air, 0.2); c.fillRect(x + cell * (q + 0.62), y + high * (r + 0.55), cell * 0.52, high * 0.52); } }
      x += w + (next() > 0.72 ? f.w * 0.02 : 0);
    }
  }
};
/** A river finding its way through low country to the sea. */
export const river: Paint = (c, f, p, o) => {
  const { sky: air, land: field, deep } = steps(p), top = Math.max(f.h * 0.43, o.below + f.h * 0.06), h = f.h - top, sheen = mix(air, "#ffffff", 0.4); sky(c, f, p, o.below, top + h * 0.2, air); blob(c, f.w * 0.6, top + h * 0.17, f.w * 0.36, sheen, 0.5);
  const ridge = rolling("river ridge", 5); land(c, f, (x) => top + h * 0.12 + ridge(x / 150) * h * 0.055, mix(p.bg, field, 0.4)); const start = top + h * 0.2, long = f.h - start; land(c, f, () => start, across(c, start, f.h, field, deep));
  // Fields: long bands that spread apart as they come closer.
  for (let i = 0; i < 9; i++) { const y = start + long * ((i + 0.6) / 9) ** 1.7, bank = rolling(`field${i}`, 2); land(c, f, (x) => y + bank(x / 340) * long * (0.02 + i * 0.008), i % 4 === 1 ? mix(mix(p.bg, air, 0.28), field, i * 0.05) : i % 2 ? mix(field, p.bg, 0.4) : mix(field, deep, 0.1 + i * 0.09)); }
  const middle = (t: number) => f.w * (0.6 + Math.sin(t * 7.4 + 0.4) * (0.05 + t * 0.27) - t * 0.16), half = (t: number) => f.w * (0.006 + t ** 1.8 * 0.15), place = (t: number) => start + long * t ** 1.5 * 1.04;
  const shape = (k: number, slip: number) => { c.beginPath(); for (let i = 0; i <= 90; i++) c.lineTo(middle(i / 90) - half(i / 90) * k + slip * half(i / 90), place(i / 90)); for (let i = 90; i >= 0; i--) c.lineTo(middle(i / 90) + half(i / 90) * k + slip * half(i / 90), place(i / 90)); c.closePath(); };
  shape(1.22, 0); c.fillStyle = deep; c.fill(); shape(1, 0); c.fillStyle = across(c, start, f.h, sheen, mix(p.bg, "#ffffff", 0.35)); c.fill(); shape(0.32, -0.34); c.fillStyle = alpha("#ffffff", 0.35); c.fill();
};
