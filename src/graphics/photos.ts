import { isDark, luminance, mix } from "./palettes.ts";
import { random } from "./random.ts";
import type { Ctx } from "./draw.ts";
import type { Palette, Tone } from "./types.ts";

/* How a photo is treated. Each photo is worked on by itself, then placed on the graphic. */

export type Blank = (w: number, h: number) => HTMLCanvasElement | OffscreenCanvas;
export const TONES: { id: Tone; name: string }[] = [
  { id: "color", name: "Full color" }, { id: "film", name: "Film" }, { id: "mono", name: "Black and white" }, { id: "tint", name: "One color" },
  { id: "duo", name: "Two colors" }, { id: "halftone", name: "Printed dots" }, { id: "copy", name: "Photocopy" }, { id: "blur", name: "Blurred" },
  { id: "leak", name: "Light leak" }, { id: "motion", name: "Motion" }, { id: "riso", name: "Two-ink print" },
];
type Three = [string, string, string];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const canvasOf = (blank: Blank, w: number, h: number) => { const canvas = blank(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), c = canvas.getContext("2d", { willReadFrequently: true }) as Ctx; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; return { canvas, c }; };

/** Shadows, middle and highlights. Shadows stay very dark and highlights very light, so faces of every skin tone keep their detail. */
export function toneColors(p: Palette, tone: Tone): Three {
  const dark = isDark(p), tinted = [p.bg, p.accent, p.pop].find((c) => { const l = luminance(c); return l < 0.6; }) ?? p.bg;
  if (tone === "tint") return dark ? [mix(p.deep, "#000000", 0.25), mix(p.bg, p.glow, 0.45), mix(p.glow, "#ffffff", 0.74)] : [mix(tinted, "#0b0b12", 0.8), mix(tinted, "#0b0b12", 0.1), mix(tinted, "#ffffff", 0.88)];
  if (tone === "duo") { const light = mix(luminance(p.pop) > 0.75 ? p.accent : p.pop, "#ffffff", 0.3), low = dark ? p.deep : mix(tinted, "#0b0b12", 0.8); return [low, mix(mix(low, light, 0.45), p.glow, 0.35), light]; }
  return ["#0b0b0c", "#7d7d7d", "#ffffff"];
}

const shade = (px: Uint8ClampedArray, i: number) => (px[i] * 54 + px[i + 1] * 183 + px[i + 2] * 19) >> 8;
/** The darkest and lightest parts, so flat or dark photos can be evened out. Only part of the way, so they still look like themselves. */
function range(px: Uint8ClampedArray) {
  const count = new Uint32Array(256), step = Math.max(1, Math.floor(px.length / 4 / 60_000)) * 4; let seen = 0;
  for (let i = 0; i < px.length; i += step) if (px[i + 3] > 200) { count[shade(px, i)]++; seen++; }
  const at = (share: number) => { let sum = 0; for (let v = 0; v < 256; v++) { sum += count[v]; if (sum >= seen * share) return v; } return 255; };
  return { low: at(0.01) * 0.8, high: 255 - (255 - at(0.99)) * 0.8 };
}
/** Recolors a photo from its lightness. See-through parts stay see-through. `bite` above 0 pushes the middle toward black or white. */
export function recolor(c: Ctx, w: number, h: number, [dark, middle, light]: Three, bite = 0) {
  const data = c.getImageData(0, 0, w, h), px = data.data, { low, high } = range(px), [a, m, b] = [rgb(dark), rgb(middle), rgb(light)], table = new Uint8ClampedArray(768);
  for (let v = 0; v < 256; v++) { const flat = Math.min(1, Math.max(0, (v - low) / Math.max(1, high - low))), t = flat + (flat * flat * (3 - 2 * flat) - flat) * bite, first = t < 0.5, s = first ? t * 2 : t * 2 - 1; for (let k = 0; k < 3; k++) table[v * 3 + k] = first ? a[k] + (m[k] - a[k]) * s : m[k] + (b[k] - m[k]) * s; }
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]) { const v = shade(px, i) * 3; px[i] = table[v]; px[i + 1] = table[v + 1]; px[i + 2] = table[v + 2]; }
  c.putImageData(data, 0, 0);
}
/** Softer blacks, slightly quieter color and warm highlights. */
function film(c: Ctx, w: number, h: number) {
  const data = c.getImageData(0, 0, w, h), px = data.data;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]) { const v = shade(px, i), warm = v / 255; for (let k = 0; k < 3; k++) { const x = v + (px[i + k] - v) * 0.9; px[i + k] = 13 + x * 0.93 + (k === 0 ? 7 : k === 2 ? -9 : 1) * warm; } }
  c.putImageData(data, 0, 0);
}
/** Printed dots on a slanted grid. Bright parts of the photo become big, light dots. `gap` is in pixels. */
function halftone(c: Ctx, w: number, h: number, p: Palette, gap: number, blank: Blank) {
  const cell = gap * 0.7, small = canvasOf(blank, w / cell, h / cell); small.c.drawImage(c.canvas, 0, 0, small.canvas.width, small.canvas.height);
  const { width: sw, height: sh } = small.canvas, px = small.c.getImageData(0, 0, sw, sh).data, { low, high } = range(px), dark = isDark(p);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-in"; c.fillStyle = dark ? mix(p.bg, p.deep, 0.62) : "#ffffff"; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "source-atop"; c.fillStyle = dark ? mix(p.glow, "#ffffff", 0.62) : mix(p.accent, "#0b0b12", 0.35); c.beginPath();
  const cos = Math.SQRT1_2, far = Math.ceil((w + h) / gap / 1.4) + 2;
  for (let a = 0; a < far * 2; a++) for (let b = -far; b < far; b++) {
    const x = (a - b) * gap * cos, y = (a + b) * gap * cos - gap; if (x < -gap || y < -gap || x > w + gap || y > h + gap) continue;
    const i = (Math.min(sh - 1, Math.max(0, Math.floor((y / h) * sh))) * sw + Math.min(sw - 1, Math.max(0, Math.floor((x / w) * sw)))) * 4; if (px[i + 3] < 90) continue;
    // Darker parts are lifted, so faces of every skin tone stay clear.
    const t = Math.min(1, Math.max(0, (shade(px, i) - low) / Math.max(1, high - low))) ** 0.68, r = Math.sqrt(dark ? t : 1 - t) * gap * 0.64; if (r > gap * 0.09) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); }
  }
  c.fill(); c.restore();
}
/** A soft blur made by hand, because some browsers can't blur a canvas. */
function blur(c: Ctx, w: number, h: number, blank: Blank) {
  const k = 150 / Math.max(w, h), small = canvasOf(blank, w * k, h * k), { width: sw, height: sh } = small.canvas; small.c.drawImage(c.canvas, 0, 0, sw, sh);
  const data = small.c.getImageData(0, 0, sw, sh), px = data.data, r = 2;
  const pass = (count: number, length: number, at: (line: number, i: number) => number) => { const from = new Float32Array(length * 4); for (let line = 0; line < count; line++) { for (let i = 0; i < length; i++) for (let q = 0; q < 4; q++) from[i * 4 + q] = px[at(line, i) + q]; for (let i = 0; i < length; i++) for (let q = 0; q < 4; q++) { let sum = 0; for (let j = -r; j <= r; j++) sum += from[Math.min(length - 1, Math.max(0, i + j)) * 4 + q]; px[at(line, i) + q] = sum / (r * 2 + 1); } } };
  for (let n = 0; n < 3; n++) { pass(sh, sw, (y, x) => (y * sw + x) * 4); pass(sw, sh, (x, y) => (y * sw + x) * 4); }
  small.c.putImageData(data, 0, 0); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.drawImage(small.canvas, 0, 0, w, h); c.restore();
}
/** Warm light spilling in from the right edge, with the photo's own colors underneath. */
function leak(c: Ctx, w: number, h: number) {
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-atop";
  // Screen by hand: light added to a photo never makes it darker, and source-atop keeps cut-outs clean.
  const glow = (x: number, y: number, r: number, color: string, a: number) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(0.5, `rgba(${color},${a * 0.36})`); g.addColorStop(1, `rgba(${color},0)`); c.fillStyle = g; c.fillRect(0, 0, w, h); };
  glow(w * 1.06, h * 0.5, w * 0.62, "255,122,48", 0.72); glow(w * 1.08, h * 0.62, w * 0.36, "255,214,120", 0.85); glow(-w * 0.08, h * 1.02, w * 0.5, "255,92,140", 0.42);
  c.translate(w, h * 0.52); c.rotate(-0.24); for (let i = 0; i < 7; i++) { const g = c.createLinearGradient(-w * 0.9, 0, 0, 0); g.addColorStop(0, "rgba(255,240,214,0)"); g.addColorStop(1, "rgba(255,240,214,.09)"); c.fillStyle = g; c.fillRect(-w * 0.9, -h * (0.05 - i * 0.006), w * 1.2, h * (0.1 - i * 0.012)); } c.restore();
}
/** The edges slide sideways, as if the camera followed the people in the middle. The middle stays sharp. */
function motion(c: Ctx, w: number, h: number, blank: Blank) {
  const moved = canvasOf(blank, w * 0.5, h * 0.5), { width: mw, height: mh } = moved.canvas, count = 18, reach = mw * 0.026;
  for (let i = 0; i < count; i++) { moved.c.globalAlpha = 1 / (i + 1); moved.c.drawImage(c.canvas, (i / (count - 1) - 0.5) * 2 * reach, 0, mw, mh); }
  // Keep the middle of the photo as it was.
  moved.c.globalAlpha = 1; moved.c.globalCompositeOperation = "destination-out"; moved.c.save(); moved.c.translate(mw * 0.5, mh * 0.6); moved.c.scale(1, (mh * 0.42) / (mw * 0.46)); const g = moved.c.createRadialGradient(0, 0, mw * 0.3, 0, 0, mw * 0.56); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)"); moved.c.fillStyle = g; moved.c.fillRect(-mw * 2, -mh * 3, mw * 4, mh * 6); moved.c.restore();
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-atop"; c.drawImage(moved.canvas, 0, 0, w, h); c.restore();
}
/** Two inks on cream paper: a dark one for the detail, and a light one printed slightly to the side. */
function riso(c: Ctx, w: number, h: number, p: Palette, unit: number) {
  const data = c.getImageData(0, 0, w, h), px = data.data, { low, high } = range(px), size = Math.max(1, Math.round(1.5 * unit)), slip = Math.round(5 * unit), next = random("riso photo"), specks = Float32Array.from({ length: 4096 }, () => next()), light = new Float32Array(w * h);
  const warm = isDark(p) ? p.pop : p.glow === "#ffffff" ? p.deep : p.pop, first = rgb(mix(isDark(p) ? p.deep : p.ink, "#0b0b12", 0.25)), second = rgb(mix(warm, isDark(p) ? p.glow : p.bg, 0.4)), paper = rgb("#fffaf0");
  for (let i = 0, n = 0; i < px.length; i += 4, n++) light[n] = px[i + 3] ? Math.min(1, Math.max(0, (shade(px, i) - low) / Math.max(1, high - low))) : 1;
  for (let y = 0, n = 0; y < h; y++) for (let x = 0; x < w; x++, n++) {
    const i = n * 4; if (!px[i + 3]) continue; const v = light[n], v2 = light[y * w + Math.max(0, x - slip)], speck = specks[((Math.floor(y / size) * 67 + Math.floor(x / size)) * 31 + Math.floor(y / size) * 7) & 4095];
    // Soft steps, not hard dots, so faces of every skin tone keep their shape.
    const dark = Math.min(1, Math.max(0, (0.86 - v * 1.22) * 1.12 + (speck - 0.5) * 0.3)), color = Math.min(1, Math.max(0, (1.06 - v2) * 1.05 + (speck - 0.5) * 0.22));
    for (let k = 0; k < 3; k++) { const under = paper[k] + (second[k] - paper[k]) * color; px[i + k] = under + (first[k] - under) * dark; }
  }
  c.putImageData(data, 0, 0);
}
/** Treat one photo, already drawn on a canvas of its own. `unit` is how many pixels one layout unit takes. */
export function treat(c: Ctx, w: number, h: number, p: Palette, tone: Tone, unit: number, blank: Blank) {
  if (tone === "film") film(c, w, h);
  else if (tone === "blur") { blur(c, w, h, blank); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-atop"; c.globalAlpha = 0.5; c.fillStyle = isDark(p) ? mix(p.bg, p.glow, 0.5) : p.bg; c.fillRect(0, 0, w, h); c.restore(); }
  else if (tone === "leak") leak(c, w, h);
  else if (tone === "motion") motion(c, w, h, blank);
  else if (tone === "riso") riso(c, w, h, p, unit);
  else if (tone === "halftone") halftone(c, w, h, p, Math.max(3, 7 * unit), blank);
  else if (tone !== "color") recolor(c, w, h, toneColors(p, tone), tone === "copy" ? 1 : 0);
}
/** Grain left on a treated photo. */
export const GRAIN: Partial<Record<Tone, number>> = { film: 0.2, mono: 0.16, tint: 0.2, duo: 0.18, copy: 0.42, blur: 0.24, leak: 0.2, riso: 0.14 };

let tile: { made: Blank; canvas: ReturnType<Blank> } | null = null;
/** Fine film grain over a box. The same specks every time. */
export function grain(c: Ctx, x: number, y: number, w: number, h: number, strength: number, blank?: Blank, inside = false) {
  if (!blank) return;
  if (tile?.made !== blank) {
    const canvas = blank(420, 420), t = canvas.getContext("2d") as Ctx, data = t.createImageData(420, 420), next = random("grain");
    // Two rolls make middle grays more common than black or white, like real grain.
    for (let i = 0; i < data.data.length; i += 4) { const v = (next() + next()) * 127.5; data.data[i] = data.data[i + 1] = data.data[i + 2] = v; data.data[i + 3] = 255; }
    t.putImageData(data, 0, 0); tile = { made: blank, canvas };
  }
  const pattern = c.createPattern(tile.canvas, "repeat"); if (!pattern) return;
  c.save(); c.fillStyle = pattern; c.globalCompositeOperation = inside ? "source-atop" : "overlay"; c.globalAlpha = inside ? strength * 0.3 : strength; c.fillRect(x, y, w, h);
  // Overlay hardly shows on dark colors, so strong grain also gets a little light of its own.
  if (!inside && strength > 0.15) { c.globalCompositeOperation = "soft-light"; c.globalAlpha = strength; c.translate(97, 151); c.fillRect(x - 97, y - 151, w, h); }
  c.restore();
}
