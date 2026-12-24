import type { Ctx } from "./backgrounds.ts";
import type { PhotoShape } from "./types.ts";

/** Hand-drawn shapes on a 100 by 100 square, centered on 0,0. `cut` is the color for lines inside them. */
type Draw = (c: Ctx, color: string, cut: string) => void;
const line = (c: Ctx, w: number) => { c.lineWidth = w; c.lineCap = "round"; c.lineJoin = "round"; };
const poly = (c: Ctx, points: number[][]) => { c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

const sun: Draw = (c, color) => {
  c.fillStyle = color; c.strokeStyle = color; line(c, 7); c.beginPath(); c.arc(0, 0, 25, 0, 7); c.fill();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, long = i % 2 ? 41 : 47; c.beginPath(); c.moveTo(Math.cos(a) * 34, Math.sin(a) * 34); c.lineTo(Math.cos(a) * long, Math.sin(a) * long); c.stroke(); }
};
const pencil: Draw = (c, color, cut) => {
  c.save(); c.rotate(0.7); c.fillStyle = color; c.beginPath(); c.roundRect(-10, -48, 20, 74, 4); c.fill(); poly(c, [[-10, 26], [10, 26], [0, 50]]); c.fill();
  c.strokeStyle = cut; line(c, 2.5); for (const y of [-36, 25]) { c.beginPath(); c.moveTo(-10, y); c.lineTo(10, y); c.stroke(); } c.beginPath(); c.moveTo(0, -30); c.lineTo(0, 18); c.stroke(); c.restore();
};
const book: Draw = (c, color, cut) => {
  c.fillStyle = color; c.beginPath(); c.moveTo(0, -22); c.bezierCurveTo(-14, -34, -34, -34, -47, -28); c.lineTo(-47, 26); c.bezierCurveTo(-34, 20, -14, 20, 0, 32); c.bezierCurveTo(14, 20, 34, 20, 47, 26); c.lineTo(47, -28); c.bezierCurveTo(34, -34, 14, -34, 0, -22); c.fill();
  c.strokeStyle = cut; line(c, 2.6); c.beginPath(); c.moveTo(0, -20); c.lineTo(0, 28); c.stroke();
  for (const side of [-1, 1]) for (const y of [-14, -2, 10]) { c.beginPath(); c.moveTo(side * 9, y); c.quadraticCurveTo(side * 24, y - 7, side * 38, y - 5); c.stroke(); }
};
const flower: Draw = (c, color, cut) => { c.fillStyle = color; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; c.beginPath(); c.arc(Math.cos(a) * 26, Math.sin(a) * 26, 18, 0, 7); c.fill(); } c.beginPath(); c.arc(0, 0, 22, 0, 7); c.fill(); c.fillStyle = cut; c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill(); };
const spark: Draw = (c, color) => { c.fillStyle = color; for (const [x, y, r] of [[-8, 8, 38], [30, -30, 17], [34, 26, 11]]) { c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill(); } };

/** Each set has one shape per corner, so a pair never matches exactly. */
export const DECOR: { id: string; name: string; shapes: Draw[] }[] = [
  { id: "none", name: "None", shapes: [] },
  { id: "sun", name: "Sun", shapes: [sun] },
  { id: "school", name: "School", shapes: [book, pencil] },
  { id: "sparks", name: "Sparks", shapes: [spark] },
  { id: "flowers", name: "Flowers", shapes: [flower] },
];
export function drawDecor(c: Ctx, id: string, n: number, color: string, cut: string) { const set = DECOR.find((d) => d.id === id)?.shapes ?? []; set[n % set.length]?.(c, color, cut); }

/** The outline a photo is cut to. */
export function trace(c: Ctx, shape: PhotoShape, x: number, y: number, w: number, h: number) {
  c.beginPath();
  if (shape === "rounded") c.roundRect(x, y, w, h, 36);
  else if (shape === "logo") c.roundRect(x, y, w, h, 28);
  else if (shape === "circle") c.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2);
  else if (shape === "arch") { const r = Math.min(w / 2, h); c.moveTo(x, y + h); c.lineTo(x, y + r); c.arc(x + w / 2, y + r, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath(); }
  else if (shape === "hill") { const rise = Math.min(120, h * 0.2); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h); c.quadraticCurveTo(x + w / 2, y + h - rise * 2, x, y + h); c.closePath(); }
  else if (shape === "sun") { const r = w / 2, n = 18, cx = x + r, cy = y + h / 2; for (let i = 0; i <= 360; i++) { const a = (i / 360) * Math.PI * 2, d = r * (0.955 + 0.045 * Math.cos(a * n)); c.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); } c.closePath(); }
  else c.rect(x, y, w, h);
}
