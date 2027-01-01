import { blob, type Ctx } from "./draw.ts";
import { alpha, isDark, mix } from "./palettes.ts";
import { random } from "./random.ts";
import type { Format, Palette } from "./types.ts";

/* The Studio's own textures and shapes. They're drawn, so they work in any color and at any size. Each stays quiet behind the words. */

/** What every texture gets: where the words end, so bold shapes can stay below them. */
export type Room = { echo: string; family: string; below: number };
const fill = (c: Ctx, f: Format, hex: string) => { c.fillStyle = hex; c.fillRect(0, 0, f.w, f.h); };
/** Shadow, middle and light. On pale colors the light is white, so dark words stay easy to read. */
const lit = (p: Palette) => ({ deep: p.deep, bg: p.bg, glow: p.glow, dark: isDark(p) });

/** A wandering line with big bends, small nicks and fibers, the way paper tears. Gives offsets for evenly spaced points. */
export function ripped(count: number, amount: number, seed: string) {
  const next = random(seed), layers = [[26, 1], [9, 0.5], [3, 0.28], [1, 0.2]].map(([every, share]) => ({ every, share, at: Array.from({ length: Math.ceil(count / every) + 3 }, () => next() * 2 - 1) }));
  return Array.from({ length: count }, (_, i) => amount * layers.reduce((sum, l) => { const k = i / l.every, n = Math.floor(k), t = k - n, s = t * t * (3 - 2 * t); return sum + l.share * (l.at[n] + (l.at[n + 1] - l.at[n]) * s); }, 0));
}
/** A rectangle with torn edges. `inset` and `seed` make the paper and the picture on it tear a little differently. */
export function tornPath(c: Ctx, x: number, y: number, w: number, h: number, seed: string, amount = 11, inset = 0) {
  const step = 5, across = Math.max(2, Math.ceil(w / step)), down = Math.max(2, Math.ceil(h / step)), [t, b] = ["t", "b"].map((k) => ripped(across + 1, amount, seed + k)), [l, r] = ["l", "r"].map((k) => ripped(down + 1, amount, seed + k)), n = inset ? [0, 1, 2, 3].map((k) => ripped(Math.max(across, down) + 1, inset * 0.55, `${seed}in${k}`)) : null, i = (k: number, at: number) => (n ? inset + n[k][at] : 0);
  c.beginPath();
  for (let a = 0; a <= across; a++) c.lineTo(x + (w * a) / across, y + t[a] + i(0, a));
  for (let a = 0; a <= down; a++) c.lineTo(x + w + r[a] - i(1, a), y + (h * a) / down);
  for (let a = across; a >= 0; a--) c.lineTo(x + (w * a) / across, y + h + b[a] - i(2, a));
  for (let a = down; a >= 0; a--) c.lineTo(x + l[a] + i(3, a), y + (h * a) / down);
  c.closePath();
}
export const PAPER = "#f3eee4";
/** A soft shadow under paper. Canvas shadows ignore the scale, so it's passed in. */
export const lifted = (c: Ctx, scale: number, size = 26) => { c.shadowColor = "rgba(0,0,0,.42)"; c.shadowBlur = size * scale; c.shadowOffsetY = size * 0.35 * scale; };

/** Light spilling in from several sides. It stays softer behind the words. */
export function mesh(c: Ctx, f: Format, p: Palette, below: number) {
  const { deep, bg, glow, dark } = lit(p); fill(c, f, bg);
  blob(c, f.w * 0.02, f.h * 0.02, f.w * 1.0, deep, 0.85); blob(c, f.w * 1.05, f.h * 0.6, f.w * 0.95, glow, 0.95); blob(c, f.w * 0.05, f.h * 1.02, f.w * 0.8, mix(glow, p.pop, dark ? 0.3 : 0.1), 0.7); blob(c, f.w * 0.78, f.h * 1.08, f.w * 0.62, deep, 0.9); blob(c, f.w * 0.42, f.h * 0.62, f.w * 0.5, bg, 0.7);
  const end = Math.min(f.h, below + f.h * 0.16), g = c.createLinearGradient(0, 0, 0, end), hold = Math.min(0.95, below / end); g.addColorStop(0, alpha(bg, 0)); g.addColorStop(hold * 0.45, alpha(bg, 0.3)); g.addColorStop(hold, alpha(bg, 0.55)); g.addColorStop(1, alpha(bg, 0)); c.fillStyle = g; c.fillRect(0, 0, f.w, end);
}
/** One slanted band of light. */
export function sweep(c: Ctx, f: Format, p: Palette) {
  const { deep, bg, glow, dark } = lit(p), g = c.createLinearGradient(-f.w * 0.1, 0, f.w * 1.05, f.h * 1.02);
  for (const [at, hex] of [[0, deep], [0.3, bg], [0.56, bg], [0.76, glow], [0.84, mix(glow, dark ? p.pop : "#ffffff", 0.35)], [0.93, bg], [1, deep]] as const) g.addColorStop(at, hex); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h);
  blob(c, f.w * 1.1, -f.h * 0.05, f.w * 0.7, deep, 0.55); blob(c, 0, f.h, f.w * 0.75, deep, 0.6);
}
/** A dark room with one light on. */
export function halo(c: Ctx, f: Format, p: Palette) {
  const { deep, bg, glow, dark } = lit(p); fill(c, f, dark ? mix(bg, deep, 0.75) : bg); blob(c, f.w * 0.5, f.h * 1.0, f.w * 1.05, dark ? bg : glow, 1); blob(c, f.w * 0.5, f.h * 0.96, f.w * 0.74, glow, 0.95); blob(c, f.w * 0.5, f.h * 1.02, f.w * 0.42, mix(glow, dark ? p.pop : "#ffffff", 0.5), 0.75);
}
/** Late sun through a window, falling across a wall. */
export function pane(c: Ctx, f: Format, p: Palette) {
  const { deep, bg, glow, dark } = lit(p), g = c.createLinearGradient(0, 0, f.w, f.h); g.addColorStop(0, dark ? mix(bg, deep, 0.5) : bg); g.addColorStop(1, dark ? mix(bg, deep, 0.15) : mix(bg, "#262626", 0.05)); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h);
  c.save(); c.transform(1, -0.34, 0.12, 1, 0, 0); const w = f.w * 0.255, h = f.h * 0.23;
  for (let col = 0; col < 4; col++) for (let row = 0; row < 3; row++) for (let soft = 6; soft >= 0; soft--) { c.fillStyle = alpha(dark ? mix(glow, "#ffffff", 0.12) : "#ffffff", 0.115); c.beginPath(); c.roundRect(f.w * 0.1 + col * (w + 26) - soft * 3, f.h * 0.72 + row * (h + 26) - soft * 3, w + soft * 6, h + soft * 6, 6 + soft * 3); c.fill(); }
  c.restore(); blob(c, f.w * 0.05, f.h * 0.95, f.w * 0.75, deep, dark ? 0.75 : 0.25);
}
/** Map lines, as on a walking map. */
export function contour(c: Ctx, f: Format, p: Palette) {
  const { deep, bg, glow, dark } = lit(p), next = random("contour"); fill(c, f, bg); blob(c, f.w * 0.95, f.h * 0.8, f.w * 1.05, dark ? glow : "#ffffff", 0.55); blob(c, 0, 0, f.w * 0.9, deep, 0.6);
  c.lineWidth = 2.6; c.strokeStyle = alpha(dark ? "#ffffff" : p.ink, dark ? 0.17 : 0.12);
  for (const [cx, cy, count, gap] of [[0.86, 0.74, 34, 34]] as const) { const bends = [2, 3, 5, 7].map((n) => ({ n, a: (0.2 / Math.sqrt(n)) * (0.5 + next()), turn: next() * 6.28 })); for (let k = 1; k <= count; k++) { c.beginPath(); for (let i = 0; i <= 180; i++) { const t = (i / 180) * Math.PI * 2, r = k * gap * (1 + bends.reduce((s, b) => s + b.a * Math.sin(b.n * t + b.turn + k * 0.05), 0)); c.lineTo(f.w * cx + Math.cos(t) * r * 1.08, f.h * cy + Math.sin(t) * r); } c.closePath(); c.stroke(); } }
}
/** Sheets of paper cut in loose curves and stacked, each a step lighter, around the lower corner. */
export function cutouts(c: Ctx, f: Format, p: Palette, below: number, scale: number) {
  const { deep, bg, glow, dark } = lit(p), next = random("cut"); fill(c, f, dark ? mix(bg, deep, 0.35) : bg); const top = Math.max(f.h * 0.4, below + 40), reach = (f.h - top) * 1.12, edge = dark ? deep : p.ink;
  const steps = [mix(bg, edge, dark ? 0.05 : 0.04), mix(bg, glow, 0.35), mix(bg, glow, 0.72), glow, mix(glow, "#ffffff", dark ? 0.32 : 0.6), dark ? deep : mix(bg, "#262626", 0.2)], turn = [2, 3, 5].map((n) => ({ n, a: 0.13 / Math.sqrt(n), at: next() * 6.28 }));
  for (const [i, hex] of steps.entries()) { const r = reach * (1.16 - i * 0.18), n = 120; c.save(); lifted(c, scale, 22); c.shadowColor = "rgba(0,0,0,.3)"; c.fillStyle = hex; c.beginPath(); for (let k = 0; k <= n; k++) { const t = (k / n) * Math.PI * 2, wave = 1 + turn.reduce((s, b) => s + b.a * Math.sin(b.n * t + b.at + i * 0.42), 0); c.lineTo(f.w * 0.94 + Math.cos(t) * r * wave * 1.12, f.h * 1.02 + Math.sin(t) * r * wave * 0.86); } c.closePath(); c.fill(); c.restore(); }
}
/** Quarter and half circles on a big grid. */
export function blocks(c: Ctx, f: Format, p: Palette, below: number) {
  const { deep, bg, glow, dark } = lit(p); fill(c, f, bg); const cols = 3, s = f.w / cols, rows = f.h - Math.max(f.h * 0.42, below + 40) > s * 1.96 ? 2 : 1, top = f.h - rows * s, low = dark ? deep : mix(bg, "#262626", 0.12), mid = mix(bg, glow, 0.4);
  // Under, over, and where the circle's middle is, as shares of the square.
  const look: [string, string, number, number][] = [[bg, mid, 1, 1], [mid, low, 0, 1], [low, glow, 1, 0], [low, glow, 0, 0], [glow, p.pop, 1, 1], [p.pop, low, 0, 1]];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const [under, over, cx, cy] = look[(r + 2 - rows) * cols + q], x = q * s, y = top + r * s; c.fillStyle = under; c.fillRect(x, y, s + 1, s + 1); c.save(); c.beginPath(); c.rect(x, y, s + 0.6, s + 0.6); c.clip(); c.fillStyle = over; c.beginPath(); c.arc(x + cx * s, y + cy * s, s, 0, 7); c.fill(); c.restore(); }
}
/** Wide slanted bands from the lower corner. */
export function bars(c: Ctx, f: Format, p: Palette, below: number) {
  const { deep, bg, glow, dark } = lit(p); fill(c, f, bg); const top = Math.max(f.h * 0.4, below + 20), turn = -0.62; c.save(); c.translate(f.w, top); c.rotate(turn); let y = 0;
  for (const [hex, h] of [[mix(bg, glow, 0.35), 96], [glow, 150], [p.pop, 44], [bg, 70], [mix(bg, glow, 0.6), 118], [dark ? deep : mix(bg, "#262626", 0.1), 1400]] as const) { c.fillStyle = hex; c.fillRect(-f.w * 2.4, y, f.w * 5, h + 1); y += h; } c.restore();
}
/** Paper from an old office copier: creases, a smudge along one side, and loose toner. */
export function copier(c: Ctx, f: Format, p: Palette) {
  const { deep, bg, glow, dark } = lit(p), next = random("copier"), ink = dark ? deep : p.ink; fill(c, f, bg); blob(c, f.w * 0.7, f.h * 0.75, f.w * 0.9, glow, 0.35);
  for (const [x0, y0, x1] of [[0, 0.505, 1], [0.5, 0, 0.508], [0, 0.76, 1]]) { const across = Math.abs(x1 - x0) > 0.5, g = across ? c.createLinearGradient(0, f.h * y0 - 34, 0, f.h * y0 + 34) : c.createLinearGradient(f.w * x0 - 34, 0, f.w * x0 + 34, 0); g.addColorStop(0, alpha(ink, 0)); g.addColorStop(0.49, alpha(ink, 0.24)); g.addColorStop(0.51, alpha(dark ? glow : "#ffffff", 0.34)); g.addColorStop(1, alpha(dark ? glow : "#ffffff", 0)); c.fillStyle = g; if (across) c.fillRect(0, f.h * y0 - 34, f.w, 68); else c.fillRect(f.w * x0 - 34, 0, 68, f.h); }
  const edge = c.createLinearGradient(f.w, 0, f.w * 0.86, 0); edge.addColorStop(0, alpha(ink, 0.6)); edge.addColorStop(1, alpha(ink, 0)); c.fillStyle = edge; c.fillRect(f.w * 0.86, 0, f.w * 0.14, f.h);
  for (let i = 0; i < 900; i++) { const r = 0.8 + next() ** 6 * 5; c.fillStyle = alpha(next() > 0.45 ? ink : dark ? glow : "#ffffff", 0.2 + next() * 0.4); c.beginPath(); c.arc(next() * f.w, next() * f.h, r, 0, 7); c.fill(); }
  for (let i = 0; i < 16; i++) { c.fillStyle = alpha(ink, 0.05 + next() * 0.08); c.fillRect(next() * f.w, 0, 1 + next() * 5, f.h); }
}
/** Sheets of torn paper, one over the other. */
export function sheets(c: Ctx, f: Format, p: Palette, below: number, scale: number) {
  const { deep, bg, glow, dark } = lit(p); fill(c, f, bg); blob(c, 0, 0, f.w, deep, dark ? 0.55 : 0.1); const top = Math.max(f.h * 0.6, below + 90), h = f.h - top;
  for (const [i, [hex, y, turn]] of ([[glow, 0, -0.05], [dark ? deep : p.pop, 0.5, 0.045]] as const).entries()) { c.save(); c.translate(f.w / 2, top + h * y); c.rotate(turn); for (const [ink, inset] of [[PAPER, 0], [hex, 13]] as const) { c.save(); if (!inset) lifted(c, scale); c.fillStyle = ink; tornPath(c, -f.w * 0.6, 0, f.w * 1.2, f.h, `sheet${i}`, 13, inset); c.fill(); c.restore(); } c.restore(); }
}
/** One word, far bigger than the graphic, running off both sides. Every other line is fainter. */
export function echo(c: Ctx, f: Format, p: Palette, { echo: said, family }: Room) {
  const { deep, bg, glow, dark } = lit(p); fill(c, f, bg); blob(c, f.w, f.h, f.w * 1.1, glow, 0.6); blob(c, 0, 0, f.w * 0.9, deep, dark ? 0.6 : 0.2);
  const word = said.toUpperCase().slice(0, 18), space = (px: number) => { if ("letterSpacing" in c) c.letterSpacing = `${px}px`; }; c.textBaseline = "alphabetic"; c.font = `900 200px ${family}`; space(-10);
  const size = Math.min(560, Math.max(290, (200 * f.w * 1.5) / Math.max(1, c.measureText(word).width))), step = size * 0.78; c.font = `900 ${size}px ${family}`; space(-size * 0.055); const ink = dark ? "#ffffff" : p.ink, w = c.measureText(word).width + size * 0.2;
  for (let y = size * 0.62, i = 0; y < f.h + size; y += step, i++) for (let x = i % 2 ? -w * 0.62 : -size * 0.12; x < f.w; x += w) { c.fillStyle = alpha(ink, (i % 2 ? 0.045 : 0.1) * (dark ? 1 : 0.6)); c.fillText(word, x, y); }
  space(0);
}
/** Printed dots that swell toward the lower corner, and fade out under the words. */
export function dots(c: Ctx, f: Format, p: Palette, below: number) {
  const { deep, bg, glow, dark } = lit(p); fill(c, f, bg); blob(c, 0, 0, f.w, deep, dark ? 0.6 : 0.1); c.fillStyle = dark ? glow : mix(bg, p.pop, 0.55); const gap = 25; c.beginPath();
  for (let y = 0, r = 0; y < f.h + gap; y += gap * 0.5, r++) for (let x = r % 2 ? gap / 2 : 0; x < f.w + gap; x += gap) { const near = 1 - Math.hypot((f.w * 1.02 - x) / f.w, (f.h * 1.02 - y) / f.h) / 1.02, d = gap * 0.6 * Math.min(1, near * 1.15) * Math.min(1, Math.max(0.25, (y - below + 60) / 240)); if (d > 1.6) { c.moveTo(x + d, y); c.arc(x, y, d, 0, 7); } } c.fill();
}
