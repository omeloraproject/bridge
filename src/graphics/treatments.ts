import { blob, type Ctx } from "./draw.ts";
import { alpha, isDark, mix } from "./palettes.ts";
import { partners } from "./partners.ts";
import { random } from "./random.ts";
import { lifted } from "./textures.ts";
import type { Format, Palette } from "./types.ts";

/* The second set of backgrounds: pattern, print, light and paper. Behind the words they keep to the background color. Below them, other colors come in. Bold shapes keep below the words. */

type Room = { echo: string; family: string; below: number; scale: number };
type Paint = (c: Ctx, f: Format, p: Palette, o: Room) => void;
const TAU = Math.PI * 2;
/** Steps away from the background color. `lo` is safe behind words. `hi` is lighter, for below them. */
const steps = (p: Palette) => ({ dark: isDark(p), lo: (k: number) => mix(p.bg, p.deep, k), hi: (k: number) => mix(p.bg, p.glow, k), line: isDark(p) ? "#ffffff" : p.ink, ...partners(p) });
/** A second color that stays clean when it mixes with the background: pink light on blue, yellow on green and red. */
function mate(p: Palette) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.bg.slice(i, i + 2), 16)); if (r >= g && r >= b) return p.pop; if (g >= b) return "#ffe27a"; return r > 120 && r > g ? "#ff9fd0" : g > 90 && Math.abs(g - b) < 45 ? "#c9f7b4" : "#ffb3d6"; }
const base = (c: Ctx, f: Format, hex: string) => { c.fillStyle = hex; c.fillRect(0, 0, f.w, f.h); };
/** The background color laid back over the pattern behind the words. It's gone just below them. */
function hush(c: Ctx, f: Format, p: Palette, below: number, strength: number) { const end = Math.min(f.h, below + f.h * 0.14), g = c.createLinearGradient(0, 0, 0, end); g.addColorStop(0, alpha(p.bg, strength * 0.8)); g.addColorStop(Math.min(0.95, below / end), alpha(p.bg, strength)); g.addColorStop(1, alpha(p.bg, 0)); c.fillStyle = g; c.fillRect(0, 0, f.w, end); }
/** A smooth wandering value, about -1 to 1. */
function drifting(seed: string, parts = 4) { const next = random(seed), waves = Array.from({ length: parts }, (_, i) => ({ f: 0.6 + i * 0.75 + next() * 0.4, a: 1 / (i + 1.4), at: next() * TAU })), whole = waves.reduce((s, w) => s + w.a, 0); return (t: number) => waves.reduce((s, w) => s + w.a * Math.sin(t * w.f + w.at), 0) / whole; }
/** A closed line around a point, from a radius for every angle. */
function ring(c: Ctx, x: number, y: number, radius: (t: number) => number, points = 220) { c.beginPath(); for (let i = 0; i < points; i++) { const t = (i / points) * TAU, r = radius(t); c.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); } c.closePath(); }
/** Where shapes that stay clear of the words begin. */
const floor = (f: Format, below: number, least = 0.46) => Math.min(f.h, Math.max(f.h * least, below + f.h * 0.035));

/** Petals from one flower, so large that only a few fit. */
export const petals: Paint = (c, f, p, o) => {
  const { lo, sky, land, deep, spark } = steps(p), next = random("petals"); base(c, f, p.bg); const x = f.w * 1.06, y = f.h * 1.1;
  for (const layer of [0, 1, 2]) for (let i = 0; i < 6; i++) {
    const turn = Math.PI * (0.98 + i * 0.135) + layer * 0.17 + next() * 0.08, long = f.h * [1.12, 0.84, 0.55][layer] * (0.92 + next() * 0.16), wide = long * (0.17 + next() * 0.035), bend = long * 0.09;
    c.save(); c.translate(x, y); c.rotate(turn); const g = c.createLinearGradient(long * 0.2, 0, long, 0); for (const [at, hex] of layer === 0 ? [[0, lo(0.4)], [1, lo(0.16)]] as const : layer === 1 ? [[0, deep], [1, mix(land, p.bg, 0.15)]] as const : [[0, mix(sky, spark, 0.8)], [1, sky]] as const) g.addColorStop(at, hex); c.fillStyle = g;
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(long * 0.3, -wide * 0.7, long * 0.72, -wide * 1.5 + bend, long, bend * 0.6); c.bezierCurveTo(long * 0.86, wide * 1.15 + bend, long * 0.36, wide * 1.05, 0, 0); c.fill(); c.restore();
  }
  hush(c, f, p, o.below, 0.45);
};
/** Poppies seen from above, cut simply, in rings of a few colors. */
export const blooms: Paint = (c, f, p, o) => {
  const { lo, sky, land, deep, spark } = steps(p); base(c, f, p.bg);
  for (const [i, [x, y, r, lobes]] of ([[0.98, 0.1, 0.5, 5], [0.12, 0.93, 0.66, 6], [0.99, 0.8, 0.4, 5]] as const).entries()) {
    const wave = drifting(`bloom${i}`), tones = i === 1 ? [mix(p.bg, sky, 0.62), land, sky, deep] : i ? [land, sky, deep, spark] : [lo(0.12), lo(0.2), lo(0.12), lo(0.28)];
    for (const [k, hex] of tones.entries()) { const size = f.w * r * (1 - k * 0.235); c.fillStyle = hex; ring(c, f.w * x + k * 9 * (i % 2 ? 1 : -1), f.h * y - k * 7, (t) => size * (1 + 0.13 * Math.pow(Math.abs(Math.sin((t * lobes) / 2 + k * 0.5 + i)), 0.7) - 0.08 + wave(Math.sin(t) * 2 + k) * 0.035)); c.fill(); }
  }
  hush(c, f, p, o.below, 0.35);
};
/** Lines that run side by side and swell, like water. */
export const ripples: Paint = (c, f, p, o) => {
  const { dark, line, land, deep } = steps(p), g = c.createLinearGradient(0, 0, 0, f.h), end = Math.min(0.6, o.below / f.h + 0.04); g.addColorStop(0, p.bg); g.addColorStop(end, p.bg); g.addColorStop(end + (1 - end) * 0.6, mix(p.bg, land, 0.8)); g.addColorStop(1, dark ? deep : mix(land, deep, 0.4)); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h);
  const a = drifting("ripple-a"), b = drifting("ripple-b"); c.lineWidth = 3; c.lineCap = "round";
  for (let y = -160, i = 0; y < f.h + 160; y += 27, i++) { c.strokeStyle = alpha(line, (dark ? 0.12 : 0.1) + 0.14 * Math.max(0, y / f.h - 0.35)); c.beginPath(); for (let x = -10; x <= f.w + 10; x += 12) { const lift = 0.35 + (y / f.h) * 0.9; c.lineTo(x, y + a(x / 235 + i * 0.045) * 72 * lift + b(x / 410 - i * 0.07) * 54 * lift); } c.stroke(); }
};
/** Land seen from above, in flat steps from one color to the next. */
export const terrain: Paint = (c, f, p, o) => {
  const { lo, line, sky, land } = steps(p); base(c, f, p.bg);
  for (const [i, [x, y, reach, count, up]] of ([[1.02, 0.12, 0.62, 6, 0], [0.2, 0.98, 0.98, 9, 1]] as const).entries()) {
    const wave = drifting(`land${i}`, 5);
    for (let k = 0; k < count; k++) { const size = f.w * reach * (1 - k / count); c.fillStyle = up ? (k < 4 ? mix(p.bg, land, 0.22 + k * 0.26) : mix(land, sky, (k - 3) * 0.2)) : lo(0.05 + k * 0.035); ring(c, f.w * x, f.h * y, (t) => size * (1 + 0.3 * wave(Math.cos(t) * 1.9 + k * 0.06) + 0.12 * wave(Math.sin(t) * 3.2 + 4))); c.fill(); c.lineWidth = 2.4; c.strokeStyle = alpha(line, up ? 0.2 : 0.07); c.stroke(); }
  }
  hush(c, f, p, o.below, 0.25);
};
/** Big squares, two close shades. A few lower ones are lighter. */
export const checks: Paint = (c, f, p, o) => {
  const { lo, hi } = steps(p), s = f.w / 5, next = random("checks"), from = floor(f, o.below); base(c, f, p.bg);
  for (let r = 0; r * s < f.h; r++) for (let q = 0; q < 5; q++) if ((r + q) % 2) { const y = r * s, low = y > from - 6; c.fillStyle = low ? (next() > 0.55 ? hi(0.42) : lo(0.36)) : lo(0.15); c.fillRect(q * s, y, s + 0.5, s + 0.5); }
};
/** Moves a point as if the pattern were printed on something soft. */
const bent = (f: Format, x: number, y: number) => { const cx = f.w * 0.68, cy = f.h * 0.78, dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) / (f.w * 0.74), pull = Math.exp(-d * d * 1.5), turn = 0.75 * pull, k = 1 + 0.75 * pull; return [cx + (dx * Math.cos(turn) - dy * Math.sin(turn)) * k + 16 * Math.sin(y / 170), cy + (dx * Math.sin(turn) + dy * Math.cos(turn)) * k + 18 * Math.sin(x / 210)] as const; };
/** A checkerboard pulled out of shape. */
export const warp: Paint = (c, f, p, o) => {
  const { lo, hi } = steps(p), s = 84; base(c, f, p.bg);
  // One path for each band of color, so there are no hairlines between squares.
  for (let r = -3; r * s < f.h + s * 3; r++) for (let q = -3; q * s < f.w + s * 3; q++) if ((r + q) & 1) {
    const x = q * s, y = r * s, near = Math.exp(-((Math.hypot(x - f.w * 0.68, y - f.h * 0.78) / (f.w * 0.62)) ** 2)); c.fillStyle = y > o.below ? mix(lo(0.2), hi(0.7), near) : lo(0.15); c.beginPath();
    for (const [ax, ay, bx, by] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) for (let i = 0; i < 6; i++) { const [px, py] = bent(f, x + s * (ax + ((bx - ax) * i) / 6), y + s * (ay + ((by - ay) * i) / 6)); c.lineTo(px, py); } c.closePath(); c.fill();
  }
  hush(c, f, p, o.below, 0.35);
};
/** Fine squares, like graph paper that's been lifted by one corner. */
export const grid: Paint = (c, f, p, o) => {
  const { dark, line, lo, hi } = steps(p), s = 60; base(c, f, p.bg); blob(c, f.w * 0.7, f.h * 0.86, f.w * 0.95, dark ? hi(0.8) : lo(0.8), 0.7); c.lineWidth = 2.6; c.strokeStyle = alpha(line, dark ? 0.24 : 0.16);
  c.beginPath(); for (let x = -s * 4; x < f.w + s * 4; x += s) for (let y = -s * 4, first = true; y < f.h + s * 4; y += 14) { const [a, b] = bent(f, x, y); if (first) c.moveTo(a, b); else c.lineTo(a, b); first = false; } for (let y = -s * 4; y < f.h + s * 4; y += s) for (let x = -s * 4, first = true; x < f.w + s * 4; x += 14) { const [a, b] = bent(f, x, y); if (first) c.moveTo(a, b); else c.lineTo(a, b); first = false; } c.stroke(); hush(c, f, p, o.below, 0.6);
};
/** Wide, uneven beams from low on one side. */
export const rays: Paint = (c, f, p, o) => {
  const { lo, sky, spark } = steps(p), next = random("rays"), x = f.w * 0.86, y = f.h * 1.02; base(c, f, p.bg); const far = f.h * 1.5;
  for (let t = -Math.PI - 0.12, i = 0; t < 0.2; i++) { const wide = 0.055 + next() * 0.085; if (i % 2) { const g = c.createRadialGradient(x, y, f.w * 0.1, x, y, far); g.addColorStop(0, spark); g.addColorStop(0.2, mix(p.bg, sky, 0.75)); g.addColorStop(0.44, mix(p.bg, sky, 0.2)); g.addColorStop(0.62, lo(0.13)); g.addColorStop(1, lo(0.1)); c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(t) * far, y + Math.sin(t) * far); c.lineTo(x + Math.cos(t + wide) * far, y + Math.sin(t + wide) * far); c.closePath(); c.fill(); } t += wide; }
  hush(c, f, p, o.below, 0.25);
};
const spaced = (c: Ctx, px: number) => { if ("letterSpacing" in c) c.letterSpacing = `${px}px`; };
/** One word, set small and packed edge to edge, line after line. */
export const repeat: Paint = (c, f, p, o) => {
  const { dark, line, lo, sky, land, spark } = steps(p), size = 128, step = size * 0.86, word = `${o.echo.toUpperCase().slice(0, 18)} `, g = c.createLinearGradient(0, o.below, 0, f.h); g.addColorStop(0, p.bg); g.addColorStop(1, mix(p.bg, land, 0.9)); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h); c.textBaseline = "alphabetic"; c.font = `900 ${size}px ${o.family}`; spaced(c, -size * 0.05); const w = c.measureText(word).width;
  for (let y = size * 0.6, i = 0; y < f.h + size; y += step, i++) for (let x = -((i * w * 0.37) % w); x < f.w; x += w) { c.fillStyle = y - size > o.below ? i % 3 === 1 ? alpha(i % 2 ? sky : spark, 0.75) : alpha(line, dark ? 0.17 : 0.09) : lo(0.15); c.fillText(word, x, y); }
  spaced(c, 0);
};
/** The same word on its side, tall enough to run off both ends. Every other column is only an outline. */
export const sideways: Paint = (c, f, p, o) => {
  const { dark, line, lo, land, deep } = steps(p), word = `${o.echo.toUpperCase().slice(0, 18)}  `, size = f.w * 0.36, g = c.createLinearGradient(0, o.below, f.w * 0.3, f.h); g.addColorStop(0, p.bg); g.addColorStop(0.65, mix(p.bg, land, 0.8)); g.addColorStop(1, mix(land, deep, 0.5)); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h); c.textBaseline = "alphabetic"; c.lineJoin = "round"; c.font = `900 ${size}px ${o.family}`; spaced(c, -size * 0.05); const w = c.measureText(word).width;
  c.save(); c.translate(0, f.h); c.rotate(-Math.PI / 2); for (let col = 0; col < 4; col++) for (let x = -(col * w * 0.31) % w; x < f.h; x += w) { const y = size * 0.735 + col * size * 0.79; if (col % 2) { c.lineWidth = 3.5; c.strokeStyle = alpha(line, dark ? 0.26 : 0.18); c.strokeText(word, x, y); } else { c.fillStyle = alpha(lo(1), dark ? 0.17 : 0.3); c.fillText(word, x, y); } } c.restore(); spaced(c, 0); hush(c, f, p, o.below, 0.35);
};
/** Several colors of light, blurred into each other under heavy grain. */
export const dawn: Paint = (c, f, p, o) => {
  const { dark, lo, sky, land, spark } = steps(p), y = Math.max(f.h * 0.6, o.below + f.h * 0.14); base(c, f, p.bg);
  blob(c, f.w * 1.02, f.h * 0.02, f.w * 0.8, lo(0.55), dark ? 0.75 : 0.35); blob(c, f.w * 0.12, f.h * 1.0, f.w * 0.92, land, 0.95); blob(c, f.w * 1.02, y + f.h * 0.1, f.w * 0.66, sky, 1); blob(c, f.w * 0.72, f.h * 1.08, f.w * 0.5, spark, 0.8); blob(c, f.w * 0.42, y + f.h * 0.08, f.w * 0.4, p.bg, 0.6); hush(c, f, p, o.below, 0.7);
};
/** Soft folds, like cloth or a page about to turn. */
export const folds: Paint = (c, f, p, o) => {
  const { lo, sky, land } = steps(p), wave = drifting("folds"), top = f.h * 0.16; base(c, f, p.bg);
  for (let i = 0; i < 13; i++) { const y = top + i * f.h * 0.088, g = c.createLinearGradient(0, y - 40, f.w * 0.16, y + f.h * 0.2), low = y > o.below, t = Math.max(0, (y - o.below) / (f.h - o.below)), tone = mix(p.bg, land, Math.min(1, t * 1.3)); g.addColorStop(0, low ? mix(tone, sky, 0.75) : lo(0.02)); g.addColorStop(0.4, low ? mix(tone, sky, 0.15) : lo(0.08)); g.addColorStop(1, low ? mix(tone, land, 0.5) : lo(0.2)); c.fillStyle = g; c.beginPath(); c.moveTo(-10, f.h + 10); for (let x = -10; x <= f.w + 10; x += 16) c.lineTo(x, y + wave(x / 300 + i * 0.17) * 128 - x * 0.16); c.lineTo(f.w + 10, f.h + 10); c.closePath(); c.fill(); }
  hush(c, f, p, o.below, 0.4);
};
/** Two inks that don't quite line up, with the specks and thin patches of a risograph. */
export const riso: Paint = (c, f, p, o) => {
  const { dark, land, deep, spark } = steps(p), next = random("riso"), top = floor(f, o.below, 0.5), h = f.h - top; base(c, f, p.bg);
  const r = Math.min(f.w * 0.3, h * 0.4), sun = () => { c.beginPath(); c.arc(f.w * 0.66, top + h * 0.45, r, 0, 7); }, wave = [drifting("near ridge", 5), drifting("far ridge", 5)];
  const ridge = (i: 0 | 1, slip = 0) => { c.beginPath(); c.moveTo(-10, f.h + 10); for (let x = -10; x <= f.w + 10; x += 6) c.lineTo(x + slip, top + h * (i ? 0.6 : 0.8) + slip - wave[i](x / (i ? 120 : 150)) * h * (i ? 0.17 : 0.13) - (i ? 1 : -1) * (x / f.w - 0.5) * h * 0.14); c.lineTo(f.w + 20, f.h + 10); c.closePath(); };
  const thin = (hex: string) => { c.fillStyle = alpha(hex, 0.6); c.beginPath(); for (let k = 0; k < 2600; k++) { const px = next() * f.w, py = top - h * 0.1 + next() * h * 1.15, d = 0.8 + next() ** 5 * 4.4; c.moveTo(px + d, py); c.arc(px, py, d, 0, 7); } c.fill(); };
  const print = (hex: string, shape: () => void) => { c.save(); c.fillStyle = hex; shape(); c.fill(); c.clip(); thin(p.bg); c.restore(); };
  // Where the inks cross, they print over each other and turn darker.
  print(spark, sun); c.save(); c.globalAlpha = 0.86; c.fillStyle = land; ridge(1, 5); c.fill(); c.restore(); print(deep, () => ridge(0));
  c.save(); ridge(0); c.clip(); c.strokeStyle = alpha(dark ? p.glow : "#ffffff", 0.32); c.lineWidth = 2.5; for (let k = 1; k < 9; k++) { c.save(); c.translate(0, k * h * 0.045); ridge(0); c.stroke(); c.restore(); } c.restore();
  c.fillStyle = alpha(p.deep, 0.28); c.beginPath(); for (let k = 0; k < 800; k++) { const px = next() * f.w, py = next() * f.h, d = 0.7 + next() ** 4 * 2.4; c.moveTo(px + d, py); c.arc(px, py, d, 0, 7); } c.fill();
};
/** Sheets of paper with loosely cut tops, one in front of the next. */
export const strata: Paint = (c, f, p, o) => {
  const { sky, land, deep, spark } = steps(p), top = floor(f, o.below, 0.5), h = f.h - top, tones = [mix(p.bg, land, 0.4), mix(p.bg, sky, 0.65), mix(sky, "#ffffff", 0.5), spark, land, deep]; base(c, f, p.bg);
  for (const [i, hex] of tones.entries()) { const wave = drifting(`sheet${i}`, 3), y = top + h * (0.08 + i * 0.158), lean = (i % 2 ? 1 : -1) * h * 0.13; c.save(); lifted(c, o.scale, 24); c.shadowColor = "rgba(0,0,0,.26)"; c.shadowOffsetY = -5 * o.scale; c.fillStyle = hex; c.beginPath(); c.moveTo(-60, f.h + 60); for (let x = -60; x <= f.w + 60; x += 14) c.lineTo(x, y + wave(x / 215) * h * 0.105 + lean * (x / f.w - 0.5)); c.lineTo(f.w + 60, f.h + 60); c.closePath(); c.fill(); c.restore(); }
};
/** A few large plain shapes, weighted to one side. */
export const offset: Paint = (c, f, p, o) => {
  const { dark, lo, hi } = steps(p), top = floor(f, o.below), h = f.h - top, u = f.w / 12; base(c, f, p.bg);
  c.fillStyle = lo(0.13); c.fillRect(u * 9, 0, u * 3, f.h); c.fillStyle = hi(0.5); c.beginPath(); c.roundRect(u * 7, top + h * 0.02, u * 5 + 40, h * 1.2, [u * 2.5, 0, 0, 0]); c.fill();
  c.fillStyle = dark ? lo(0.6) : lo(0.95); c.beginPath(); c.moveTo(u * 7, f.h); c.arc(u * 7, f.h, Math.min(u * 5, h * 0.74), Math.PI, Math.PI * 1.5); c.closePath(); c.fill();
  c.fillStyle = p.pop; c.beginPath(); c.moveTo(u * 12, f.h); c.arc(u * 12, f.h, u * 3.1, Math.PI, Math.PI * 1.5); c.closePath(); c.fill();
  c.fillStyle = hi(0.28); c.fillRect(0, f.h - h * 0.3, u * 2, h * 0.3);
};
/** Blocks that climb toward one side. */
export const stairs: Paint = (c, f, p, o) => {
  const { dark, lo, hi } = steps(p), top = floor(f, o.below), h = f.h - top, cols = [0.2, 0.36, 0.3, 0.62, 0.84, 1], w = f.w / 6, tones = [hi(0.3), lo(0.32), hi(0.62), p.pop, lo(dark ? 0.72 : 0.95), hi(0.45)]; base(c, f, p.bg);
  for (const [i, share] of cols.entries()) { const tall = h * share, x = i * w, y = f.h - tall; c.fillStyle = tones[i]; if (i === 1 || i === 3) { c.beginPath(); c.roundRect(x, y, w + 0.6, tall + 10, [w / 2, w / 2, 0, 0]); c.fill(); } else if (i === 4) { c.beginPath(); c.moveTo(x, f.h); c.lineTo(x, y + w); c.arc(x + w, y + w, w, Math.PI, Math.PI * 1.5); c.lineTo(x + w + 0.6, f.h); c.closePath(); c.fill(); } else c.fillRect(x, y, w + 0.6, tall); }
};
/** Light that got into the camera: warm along one edge, with a soft streak. */
export const leak: Paint = (c, f, p, o) => {
  const { dark, lo, sky: warm, land } = steps(p), g = c.createLinearGradient(0, 0, f.w, f.h); g.addColorStop(0, lo(dark ? 0.3 : 0.12)); g.addColorStop(0.55, p.bg); g.addColorStop(1, mix(p.bg, land, 0.7)); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h);
  const y = Math.max(f.h * 0.72, o.below + f.h * 0.2); blob(c, f.w * 1.08, y, f.w * 0.78, warm, 0.95); blob(c, f.w * 1.1, y + f.h * 0.06, f.w * 0.46, mix(warm, "#ffffff", 0.6), 0.95); blob(c, -f.w * 0.1, f.h * 1.02, f.w * 0.75, land, 0.9);
  c.save(); c.translate(f.w, y + f.h * 0.02); c.rotate(-0.2); for (let i = 0; i < 9; i++) { const s = c.createLinearGradient(-f.w * 1.1, 0, 0, 0); s.addColorStop(0, alpha("#ffffff", 0)); s.addColorStop(1, alpha("#ffffff", dark ? 0.075 : 0.14)); c.fillStyle = s; c.fillRect(-f.w * 1.1, -58 + i * 6, f.w * 1.3, 116 - i * 12); } c.restore(); hush(c, f, p, o.below, 0.45);
};
/** Color passing quickly, the way lights look from a moving bus. */
export const motion: Paint = (c, f, p, o) => {
  const { lo, sky, land, spark } = steps(p), next = random("motion"); base(c, f, p.bg); c.save(); c.translate(f.w / 2, f.h / 2); c.rotate(-0.13); c.translate(-f.w / 2, -f.h / 2);
  for (let i = 0; i < 150; i++) { const y = -f.h * 0.12 + next() * f.h * 1.24, tall = 5 + next() ** 2 * 74, x = -f.w * 0.3 + next() * f.w * 0.9, long = f.w * (0.5 + next() * 0.9), low = y > o.below, pick = next(), hex = low ? (pick > 0.86 ? spark : pick > 0.5 ? sky : land) : lo(0.5), a = low ? 0.26 + next() * 0.3 : 0.05 + next() * 0.12, g = c.createLinearGradient(x, 0, x + long, 0); g.addColorStop(0, alpha(hex, 0)); g.addColorStop(0.5, alpha(hex, a)); g.addColorStop(1, alpha(hex, 0)); c.fillStyle = g; for (let k = 0; k < 3; k++) c.fillRect(x, y + k * tall * 0.12, long, tall * (1 - k * 0.24)); }
  c.restore(); hush(c, f, p, o.below, 0.3);
};
/** Rounded sheets of colored film, one over another. */
export const overlap: Paint = (c, f, p, o) => {
  const { dark, lo, hi } = steps(p), y = floor(f, o.below, 0.44); base(c, f, p.bg);
  for (const [x, top, w, h, turn, hex, a] of [[0.62, -0.1, 0.62, 0.75, 0.32, lo(0.6), 0.2], [-0.2, y / f.h, 0.86, 0.44, -0.3, hi(1), 0.42], [0.3, y / f.h + 0.06, 0.92, 0.36, 0.24, dark ? lo(1) : lo(1), 0.36], [0.44, y / f.h + 0.17, 0.4, 0.62, -0.42, mate(p), dark ? 0.46 : 0.4]] as const) { const [bw, bh] = [f.w * w, f.h * h]; c.save(); c.translate(f.w * x + bw / 2, f.h * top + bh / 2); c.rotate(turn); c.fillStyle = alpha(hex, a); c.beginPath(); c.roundRect(-bw / 2, -bh / 2, bw, bh, Math.min(bw, bh) * 0.42); c.fill(); c.restore(); }
  hush(c, f, p, o.below, 0.5);
};
/** Large see-through circles that darken and lighten where they cross. */
export const lenses: Paint = (c, f, p, o) => {
  const { dark, line, lo, hi } = steps(p), y = Math.max(f.h * 0.78, o.below + f.h * 0.2); base(c, f, p.bg);
  for (const [x, dy, r, hex, a] of [[0.98, -0.62, 0.4, lo(0.7), 0.16], [0.08, 0, 0.4, hi(1), 0.5], [0.44, 0.1, 0.4, lo(1), 0.34], [0.8, 0.0, 0.4, hi(1), 0.46], [1.06, 0.14, 0.34, mate(p), 0.5]] as const) { c.fillStyle = alpha(hex, a); c.beginPath(); c.arc(f.w * x, y + f.h * dy, f.w * r, 0, 7); c.fill(); c.lineWidth = 2.4; c.strokeStyle = alpha(line, dy < -0.3 ? 0.08 : dark ? 0.3 : 0.16); c.stroke(); }
  hush(c, f, p, o.below, 0.35);
};

/* From the "Bright and bold" collection. */
/** Wide arcs, one inside the next. */
export const arcs: Paint = (c, f, p, o) => { const { dark, hi, lo } = steps(p), reach = Math.min(f.w * 0.76, f.h - floor(f, o.below) + f.h * 0.06); base(c, f, p.bg); for (const [k, tone] of [0.26, 0.5, 0.78].entries()) { c.fillStyle = dark ? hi(tone) : lo(tone * 0.9); c.beginPath(); c.arc(f.w / 2, f.h * 1.05, reach * (1 - k * 0.2), 0, 7); c.fill(); } };
/** Loose brush marks. */
export const strokes: Paint = (c, f, p, o) => {
  const { dark, line } = steps(p), next = random("strokes"); base(c, f, p.bg); c.lineWidth = 25; c.lineCap = "round";
  for (let y = 34, row = 0; y < f.h + 60; y += 153, row++) for (let x = (row % 2) * 84 - 16; x < f.w + 60; x += 180) { const t = next() * TAU, q = next() > 0.5 ? 1 : -1, at = (a: number, b: number) => [x + Math.cos(t) * a - Math.sin(t) * b, y + Math.sin(t) * a + Math.cos(t) * b] as const; c.strokeStyle = alpha(line, (dark ? 0.12 : 0.08) * (y < o.below ? 0.6 : 1)); c.beginPath(); c.moveTo(...at(-66, 0)); c.bezierCurveTo(...at(-40, 56 * q), ...at(-13, 56 * q), ...at(0, 0)); c.bezierCurveTo(...at(13, -56 * q), ...at(43, -56 * q), ...at(66, -7 * q)); c.stroke(); }
};
/** Small quarter and half circles in rows along the bottom. */
export const tiles: Paint = (c, f, p, o) => {
  const { dark, lo, hi } = steps(p), next = random("tiles"), cols = 12, s = f.w / cols, rows = Math.max(2, Math.min(5, Math.floor((f.h - floor(f, o.below, 0.6)) / s))), tones = [dark ? "#ffffff" : p.ink, p.pop, hi(0.6), lo(0.55), hi(1)]; base(c, f, p.bg); let above: string[] = [];
  for (let r = 0; r < rows; r++) { const now: string[] = []; for (let q = 0; q < cols; q++) { let hex: string; do hex = tones[Math.floor(next() * tones.length)]; while (hex === above[q] || hex === now[q - 1]); now.push(hex); c.save(); c.translate(q * s + s / 2, f.h - (rows - r) * s + s / 2); c.rotate((Math.floor(next() * 4) * Math.PI) / 2); c.fillStyle = hex; c.beginPath(); const kind = next(); if (kind < 0.5) { c.moveTo(-s / 2, -s / 2); c.arc(-s / 2, -s / 2, s, 0, Math.PI / 2); } else if (kind < 0.85) c.arc(0, -s / 4, s / 2, 0, Math.PI); else c.arc(0, 0, s / 2, 0, 7); c.closePath(); c.fill(); c.restore(); } above = now; }
};
