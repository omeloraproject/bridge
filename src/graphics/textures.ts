import type { Ctx } from "./draw.ts";
import { random } from "./random.ts";

/* Paper, for photos that are torn, printed or cut out. */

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
