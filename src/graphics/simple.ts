import type { Ctx } from "./draw.ts";
import { isDark, mix } from "./palettes.ts";
import { partners } from "./partners.ts";
import type { Format, Palette } from "./types.ts";

/* Real things, drawn with as few flat shapes as they need: one idea each, two or three matte colors, no fades, no texture and no detail. */

type Room = { below: number; symbol: number };
type Paint = (c: Ctx, f: Format, p: Palette, o: Room) => void;
/** `far` is the shape at the back, `near` is the one in front, and `spark` is for the sun, a door or the middle of a flower. */
type Trio = { far: string; near: string; spark: string };
const t = (far: string, near: string, spark: string): Trio => ({ far, near, spark });
const TRIOS: Record<string, Trio> = {
  "matte-yellow": t("#ee9a5f", "#d96a4e", "#fff3d2"), "matte-sky": t("#a9d3ea", "#1f4f86", "#f8d36b"), "matte-coral": t("#f6b08a", "#8c3557", "#f8d36b"), "matte-teal": t("#8fcdb8", "#1d5078", "#f8d36b"),
  "matte-lilac": t("#cdb6ea", "#4d3f93", "#f8d36b"), "matte-green": t("#a7cf8c", "#1d5a57", "#f8d36b"), "matte-pink": t("#f5b3bd", "#7c3277", "#f8d36b"), "matte-orange": t("#f7bd73", "#9a3341", "#fde3a2"),
  "matte-cream": t("#f3cf74", "#dd7f5f", "#7fb6d9"), "matte-ice": t("#93c2e0", "#3f7fb6", "#f5cc63"), "matte-mist": t("#c9aeea", "#8e78cc", "#f5cc63"), "matte-petal": t("#f0a3b1", "#d2627f", "#f5cc63"), "matte-leaf": t("#a3cc9b", "#5a9b74", "#f5cc63"),
  "matte-denim": t("#7fa9d6", "#17325f", "#f8d36b"), "matte-pine": t("#7fb59a", "#123f3d", "#f8d36b"), "matte-navy": t("#4d6fae", "#0f1830", "#f8d36b"), "matte-plum": t("#9a78b8", "#2b1b3c", "#f3a7a0"),
};
/** Any other color borrows its partners, softened a little. */
const trio = (p: Palette): Trio => { const own = TRIOS[p.id.split("/")[0]]; if (own) return own; const q = partners(p), calm = isDark(p) ? "#6b6b72" : "#d8d2c8"; return { far: mix(mix(p.bg, q.sky, 0.6), calm, 0.12), near: mix(isDark(p) ? q.deep : q.land, calm, 0.12), spark: mix(q.spark, calm, 0.1) }; };

const flat = (c: Ctx, f: Format, hex: string) => { c.fillStyle = hex; c.fillRect(0, 0, f.w, f.h); };
/** Where the ground starts: always under the words, and high enough to show over people standing in front. */
const ground = (f: Format, o: Room, down = 0) => Math.min(f.h * 0.94, Math.max(o.below + f.h * 0.1, Math.min(o.symbol, f.h * 0.64)) + f.h * down);
const disc = (c: Ctx, x: number, y: number, r: number, hex: string) => { c.fillStyle = hex; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, Math.PI * 2); c.fill(); };
/** One smooth shape down to the bottom of the graphic. Points are shares of the width, and heights in units above `y`. */
function rise(c: Ctx, f: Format, y: number, points: [number, number][], hex: string) {
  const at = points.map(([x, up]) => [x * f.w, y - up]); c.fillStyle = hex; c.beginPath(); c.moveTo(at[0][0], f.h + 4); c.lineTo(at[0][0], at[0][1]);
  for (let i = 1; i < at.length; i++) { const [ax, ay] = at[i - 1], [bx, by] = at[i], m = (ax + bx) / 2; c.bezierCurveTo(m, ay, m, by, bx, by); } c.lineTo(at[at.length - 1][0], f.h + 4); c.closePath(); c.fill();
}

/** Half a sun, resting on flat water. */
export const sun: Paint = (c, f, p, o) => { const q = trio(p), y = ground(f, o, 0.14), r = Math.min(f.w * 0.27, Math.max(0, y - o.below - f.h * 0.03)); flat(c, f, p.bg); disc(c, f.w * 0.64, y, r, q.spark); c.fillStyle = q.near; c.fillRect(0, y, f.w, f.h - y + 2); };
/** One wave about to break. */
export const wave: Paint = (c, f, p, o) => {
  const q = trio(p), y = ground(f, o, 0.17), k = Math.min(1, Math.max(0.3, (y - o.below) / (f.h * 0.27))), up = (n: number) => y - n * k, w = f.w; flat(c, f, p.bg);
  c.fillStyle = q.far; c.beginPath(); c.moveTo(-4, f.h + 4); c.lineTo(-4, up(-40)); c.bezierCurveTo(w * 0.24, up(-30), w * 0.3, up(300), w * 0.6, up(292)); c.bezierCurveTo(w * 0.77, up(286), w * 0.85, up(176), w * 0.8, up(84)); c.bezierCurveTo(w * 0.77, up(162), w * 0.68, up(186), w * 0.61, up(138)); c.bezierCurveTo(w * 0.52, up(72), w * 0.62, up(-40), w * 0.84, up(-56)); c.lineTo(w + 4, up(-60)); c.lineTo(w + 4, f.h + 4); c.closePath(); c.fill();
  rise(c, f, y, [[-0.01, -92 * k], [0.3, -40 * k], [0.72, -128 * k], [1.01, -78 * k]], q.near);
};
/** Two hills. */
export const hills: Paint = (c, f, p, o) => { const q = trio(p), y = ground(f, o, 0.1), k = Math.min(1, Math.max(0, (y - o.below) / (f.h * 0.16))); flat(c, f, p.bg); rise(c, f, y, [[-0.02, -60], [0.66, 130 * k], [1.3, -120]], q.far); rise(c, f, y, [[-0.35, 20], [0.12, 0], [1.02, -260]], q.near); };
/** Two mountains. */
export const peaks: Paint = (c, f, p, o) => {
  const q = trio(p), y = ground(f, o, 0.1), k = Math.min(1, Math.max(0, (y - o.below) / (f.h * 0.16))), low = f.h + 4, tip = (x: number, top: number, left: number, right: number, hex: string) => { const h = low - top, soft = 16, l = Math.hypot(x - left, h), r = Math.hypot(right - x, h); c.fillStyle = hex; c.beginPath(); c.moveTo(left, low); c.lineTo(x - ((x - left) / l) * soft, top + (h / l) * soft); c.quadraticCurveTo(x, top, x + ((right - x) / r) * soft, top + (h / r) * soft); c.lineTo(right, low); c.closePath(); c.fill(); };
  flat(c, f, p.bg); const tall = f.h - y; tip(f.w * 0.67, y - 140 * k, f.w * 0.67 - tall * 1.15, f.w * 0.67 + tall * 1.2, q.far); tip(f.w * 0.24, y + 60, f.w * 0.24 - tall * 0.95, f.w * 0.24 + tall * 1.0, q.near);
};
/** Three houses. One door is lit. */
export const houses: Paint = (c, f, p, o) => {
  const q = trio(p), k = Math.min(1, Math.max(0.25, (f.h * 0.9 - o.below) / (f.h * 0.46))), street = f.h * 0.9; flat(c, f, p.bg);
  const house = (x: number, w: number, up: number, roof: number, hex: string) => { const [a, b, top, over] = [x * f.w, (x + w) * f.w, street - up * k, f.w * 0.022]; c.fillStyle = hex; c.fillRect(a, top - 1, b - a, street - top + 2); c.beginPath(); c.moveTo(a - over, top); c.lineTo((a + b) / 2, top - roof * k); c.lineTo(b + over, top); c.closePath(); c.fill(); };
  house(0.06, 0.24, 210, 130, q.far); house(0.37, 0.28, 290, 160, q.near); house(0.72, 0.24, 180, 130, q.far); c.fillStyle = q.near; c.fillRect(0, street, f.w, f.h - street + 2);
  c.fillStyle = q.spark; c.fillRect(f.w * 0.465, street - 150 * k, f.w * 0.09, 150 * k);
};
/** Five buildings. */
export const city: Paint = (c, f, p, o) => {
  const q = trio(p), k = Math.min(1, Math.max(0.25, (f.h * 0.9 - o.below) / (f.h * 0.46))), street = f.h * 0.9; flat(c, f, p.bg);
  for (const [x, w, up, hex] of [[0.05, 0.17, 230, q.near], [0.25, 0.14, 350, q.far], [0.42, 0.19, 450, q.near], [0.64, 0.14, 290, q.far], [0.81, 0.15, 370, q.near]] as const) { c.fillStyle = hex; c.fillRect(x * f.w, street - up * k, w * f.w, up * k + 2); } c.fillStyle = q.near; c.fillRect(0, street, f.w, f.h - street + 2);
};
/** A river through a flat field. */
export const river: Paint = (c, f, p, o) => {
  const q = trio(p), y = ground(f, o, 0.05), d = f.h - y, w = f.w; flat(c, f, p.bg); c.fillStyle = q.near; c.fillRect(0, y, w, d + 4);
  c.fillStyle = q.far; c.beginPath(); c.moveTo(w * 0.62, y); c.bezierCurveTo(w * 0.62, y + d * 0.24, w * 0.24, y + d * 0.26, w * 0.26, y + d * 0.48); c.bezierCurveTo(w * 0.28, y + d * 0.72, w * 0.62, y + d * 0.7, w * 0.5, f.h + 4); c.lineTo(w * 0.98, f.h + 4); c.bezierCurveTo(w * 1.02, y + d * 0.62, w * 0.46, y + d * 0.6, w * 0.46, y + d * 0.45); c.bezierCurveTo(w * 0.46, y + d * 0.3, w * 0.69, y + d * 0.26, w * 0.68, y); c.closePath(); c.fill();
};
/** One big flower, growing in from the corner. */
export const flower: Paint = (c, f, p, o) => {
  const q = trio(p), x = f.w * 0.78, r = Math.min(f.w * 0.62, Math.max(f.w * 0.2, (f.h * 0.93 - o.below - f.h * 0.04))), y = f.h * 0.93; flat(c, f, p.bg); c.fillStyle = q.far;
  for (let i = 0; i < 8; i++) { c.save(); c.translate(x, y); c.rotate((i / 8) * Math.PI * 2 + 0.2); c.beginPath(); c.ellipse(0, -r * 0.6, r * 0.235, r * 0.42, 0, 0, Math.PI * 2); c.fill(); c.restore(); } disc(c, x, y, r * 0.27, q.spark);
};
