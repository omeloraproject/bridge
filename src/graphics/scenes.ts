import type { Ctx } from "./draw.ts";
import { alpha, mix } from "./palettes.ts";
import type { Format } from "./types.ts";

/*
 * Simple drawn scenes, each with one symbol and a few small details, in the style of the early sun. The top stays one color so white words are easy to read.
 * `y` is where the symbol goes: rising from behind a photo, or in the open lower half when there isn't one.
 */
const TAU = Math.PI * 2;
export const oval = (c: Ctx, x: number, y: number, rx: number, ry: number, hex: string, turn = 0) => { c.fillStyle = hex; c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, TAU); c.fill(); };
function sky(c: Ctx, f: Format, from: string, to: string, hold = 0.42) { const g = c.createLinearGradient(0, 0, 0, f.h); g.addColorStop(0, from); g.addColorStop(hold, from); g.addColorStop(1, to); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h); }
/** Two soft rings and a middle, like our sun. `draw` traces the symbol at a size. */
function rings(c: Ctx, hex: string, draw: (k: number) => void) { for (const [k, a] of [[2.1, 0.2], [1.5, 0.32], [1, 1]]) { c.fillStyle = alpha(hex, a); c.beginPath(); draw(k); c.fill(); } }
/** Whether a photo covers the lower half. */
const behind = (f: Format, y: number) => y < f.h * 0.6;
/** One brush line through some points. */
function line(c: Ctx, points: number[][], wide: number, hex: string) { c.strokeStyle = hex; c.lineWidth = wide; c.lineCap = "round"; c.lineJoin = "round"; c.beginPath(); for (const [x, y] of points) c.lineTo(x, y); c.stroke(); }

/** The two hills every scene shares: how far across and down each one sits, and its size. */
const HILLS = [[0.3, 1.1, 0.95, 0.36], [0.92, 1.12, 0.82, 0.32]];
/** The height of the ground on a hill. */
const ground = (f: Format, hill: 0 | 1, x: number) => { const [hx, hy, rx, ry] = HILLS[hill]; return f.h * (hy - ry * Math.sqrt(Math.max(0, 1 - ((x - hx) / rx) ** 2))); };
/** Hills made of a few layers, like cut paper. The lower layers lean toward the `deep` color. */
function hills(c: Ctx, f: Format, deep: string, back: string, front: string) {
  for (const [i, hex] of [back, front].entries()) {
    const [hx, hy, rx, ry] = HILLS[i], [x, y, w, h] = [f.w * hx, f.h * hy, f.w * rx, f.h * ry];
    oval(c, x, y, w, h, hex); c.save(); c.beginPath(); c.ellipse(x, y, w, h, 0, 0, TAU); c.clip();
    oval(c, x + 40, y + f.h * 0.052, w, h, mix(hex, deep, 0.16)); oval(c, x + 90, y + f.h * 0.112, w, h, mix(hex, deep, 0.3));
    c.strokeStyle = alpha("#ffffff", 0.3); c.lineWidth = 9; c.beginPath(); c.ellipse(x, y, w, h, 0, 0, TAU); c.stroke(); c.restore();
  }
}
/** Little clumps of grass standing on a hill. */
function grass(c: Ctx, f: Format, hex: string, spots: [0 | 1, number, number, number][]) { for (const [hill, x, down, s] of spots) { const gx = f.w * x, gy = ground(f, hill, x) + down; for (const [lean, tall] of [[-0.55, 0.72], [0, 1], [0.5, 0.78]]) { c.strokeStyle = hex; c.lineWidth = s * 0.17; c.lineCap = "round"; c.beginPath(); c.moveTo(gx + lean * s * 0.3, gy); c.quadraticCurveTo(gx + lean * s * 0.35, gy - s * tall * 0.6, gx + lean * s, gy - s * tall); c.stroke(); } } }
const bird = (c: Ctx, x: number, y: number, s: number, hex: string) => { c.strokeStyle = hex; c.lineWidth = s * 0.17; c.lineCap = "round"; c.beginPath(); c.moveTo(x - s, y - s * 0.2); c.quadraticCurveTo(x - s * 0.5, y - s * 0.62, x, y); c.quadraticCurveTo(x + s * 0.5, y - s * 0.62, x + s, y - s * 0.2); c.stroke(); };
const star = (c: Ctx, x: number, y: number, r: number, hex: string) => { c.fillStyle = hex; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, k = i % 2 ? r * 0.36 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } c.closePath(); c.fill(); };

/** A cloud, with a soft shadow along its underside. */
function cloud(c: Ctx, x: number, y: number, s: number, hex: string, shade = "") {
  const puffs = [[-0.5, -0.36, 0.34], [0.02, -0.56, 0.48], [0.55, -0.34, 0.31]], trace = () => { c.beginPath(); c.roundRect(x - s, y - s * 0.42, s * 2, s * 0.42, s * 0.21); for (const [dx, dy, r] of puffs) { c.moveTo(x + dx * s + r * s, y + dy * s); c.arc(x + dx * s, y + dy * s, r * s, 0, TAU); } };
  c.fillStyle = shade || hex; trace(); c.fill(); if (!shade) return;
  c.save(); trace(); c.clip(); c.fillStyle = hex; c.beginPath(); c.roundRect(x - s * 1.1, y - s * 0.62, s * 1.98, s * 0.46, s * 0.23); for (const [dx, dy, r] of puffs) { c.moveTo(x + (dx - 0.05) * s + r * s, y + (dy - 0.09) * s); c.arc(x + (dx - 0.05) * s, y + (dy - 0.09) * s, r * s, 0, TAU); } c.fill(); c.restore();
}
export function clouds(c: Ctx, f: Format, y: number) {
  sky(c, f, "#22a6ff", "#b9e6ff"); cloud(c, f.w * 0.84, y, 150, "#ffffff", "#cdecff"); cloud(c, f.w * 0.16, y + f.h * 0.1, 118, "#d9f1ff", "#b4e1ff");
  if (!behind(f, y)) {
    // A paper plane and the path it took.
    const px = f.w * 0.56, py = y + f.h * 0.025; c.save(); c.setLineDash([3, 21]); c.strokeStyle = alpha("#ffffff", 0.9); c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(f.w * 0.27, y + f.h * 0.135); c.bezierCurveTo(f.w * 0.36, y + f.h * 0.15, f.w * 0.46, y + f.h * 0.13, f.w * 0.43, y + f.h * 0.088); c.bezierCurveTo(f.w * 0.4, y + f.h * 0.055, f.w * 0.35, y + f.h * 0.1, f.w * 0.42, y + f.h * 0.1); c.quadraticCurveTo(f.w * 0.48, y + f.h * 0.09, px - 45, py + 34); c.stroke(); c.restore();
    c.save(); c.translate(px, py); c.rotate(-0.12); const at = (points: number[][], hex: string) => { c.fillStyle = hex; c.beginPath(); for (const [x, dy] of points) c.lineTo(x, dy); c.closePath(); c.fill(); };
    at([[86, -58], [-82, -4], [-28, 20]], "#ffffff"); at([[86, -58], [-28, 20], [-20, 66]], "#9fd6f8"); at([[86, -58], [-20, 66], [4, 32]], "#c9eaff"); at([[86, -58], [4, 32], [48, 52]], "#ffffff"); c.restore();
  }
  for (const [x, s, hex, shade] of [[0.02, 300, "#e2f5ff", "#c6e9ff"], [1, 290, "#e2f5ff", "#c6e9ff"], [0.54, 350, "#ffffff", "#dcf2ff"]] as const) cloud(c, f.w * x, f.h + 24, s, hex, shade);
}

/** The way the moon leans. */
const TILT = -0.45;
export function moon(c: Ctx, f: Format, y: number) {
  sky(c, f, "#4a5be0", "#a5b4ff"); const x = f.w * 0.83, r = f.w * 0.125;
  for (const [k, a] of [[2.1, 0.12], [1.5, 0.16]]) oval(c, x, y, r * k, r * k, alpha("#ffffff", a));
  c.fillStyle = "#fff0b3"; c.beginPath(); c.arc(x, y, r, TILT + 0.915, TILT + TAU - 0.915); c.arc(x + r * 0.5 * Math.cos(TILT), y + r * 0.5 * Math.sin(TILT), r * 0.8, TILT + TAU - 1.433, TILT + 1.433, true); c.closePath(); c.fill();
  c.save(); c.clip(); for (const [dx, dy, s] of [[-0.72, 0.1, 0.13], [-0.5, 0.52, 0.17], [-0.56, -0.36, 0.09], [-0.12, 0.86, 0.1]]) oval(c, x + dx * r, y + dy * r, s * r, s * r, "#f6db84"); c.restore();
  for (const [sx, dy, s] of [[0.61, -0.03, 15], [0.95, -0.16, 13], [0.5, 0.07, 11], [0.12, 0.1, 15], [0.3, 0.17, 11], [0.68, 0.2, 13]]) star(c, f.w * sx, y + f.h * dy, s, alpha("#fff6d1", 0.95));
  cloud(c, x + r * 0.55, y + r * 1.02, 88, "#c9d2ff", "#a9b6fb");
  hills(c, f, "#4a5be0", "#7284f0", "#5f71e6");
  // A few trees on the far hill.
  for (const [tx, s] of [[0.07, 1], [0.135, 1.35], [0.21, 0.9], [0.4, 0.75]]) { const px = f.w * tx, base = ground(f, 0, tx) + 14; c.fillStyle = "#4454cf"; for (const [up, wide] of [[0, 44], [36, 36], [70, 26]]) { c.beginPath(); c.moveTo(px - wide * s, base - up * s); c.lineTo(px, base - (up + 66) * s); c.lineTo(px + wide * s, base - up * s); c.closePath(); c.fill(); } }
}

export function waves(c: Ctx, f: Format, y: number) {
  sky(c, f, "#0e9fb2", "#7fdbe0"); const room = f.h - y, rise = (x: number, tall: number, long: number, shift: number) => Math.sin((x / long) * TAU + shift) * tall;
  const wave = (top: number, tall: number, long: number, shift: number, hex: string, glints: number[] = []) => {
    c.fillStyle = hex; c.beginPath(); c.moveTo(0, f.h); c.lineTo(0, top); for (let x = 0; x <= f.w + 12; x += 12) c.lineTo(x, top + rise(x, tall, long, shift)); c.lineTo(f.w, f.h); c.closePath(); c.fill();
    line(c, Array.from({ length: f.w / 12 + 2 }, (_, i) => [i * 12, top + rise(i * 12, tall, long, shift)]), 6, alpha("#ffffff", 0.28));
    for (const g of glints) line(c, Array.from({ length: 8 }, (_, i) => [f.w * g + i * 12, top + 34 + rise(f.w * g + i * 12, tall, long, shift)]), 7, alpha("#ffffff", 0.38));
  };
  oval(c, f.w * 0.2, y + room * 0.02, 104, 104, alpha("#ffffff", 0.14)); oval(c, f.w * 0.2, y + room * 0.02, 74, 74, alpha("#ffffff", 0.34)); wave(y + room * 0.42, 20, 620, 0.6, "#5fc9d2", [0.12, 0.44]);
  bird(c, f.w * 0.86, y + room * 0.03, 30, "#ffffff"); bird(c, f.w * 0.94, y + room * 0.09, 21, alpha("#ffffff", 0.85)); bird(c, f.w * 0.47, y + room * 0.12, 22, alpha("#ffffff", 0.85));
  // A folded paper boat.
  c.save(); c.translate(f.w * 0.68, y + room * 0.45); c.rotate(-0.05); const at = (points: number[][], hex: string) => { c.fillStyle = hex; c.beginPath(); for (const [px, py] of points) c.lineTo(px, py); c.closePath(); c.fill(); };
  at([[-92, 0], [0, -190], [0, 0]], "#ffffff"); at([[0, 0], [0, -190], [92, 0]], "#d9f4f5"); at([[-190, -42], [0, 6], [0, 78], [-112, 78]], "#f3fdfd"); at([[190, -42], [0, 6], [0, 78], [112, 78]], "#c5ecee");
  line(c, [[-190, -42], [0, 6], [190, -42]], 5, "#9ddde1"); line(c, [[0, 6], [0, 78]], 4, "#a9e2e5"); line(c, [[-52, -60], [-14, -138]], 4, "#d9f4f5"); c.restore();
  wave(y + room * 0.56, 24, 540, 2.4, "#36b4c1", [0.06, 0.36, 0.8]); wave(y + room * 0.74, 22, 680, 4.4, "#1ba3b3", [0.2, 0.6]); wave(y + room * 0.9, 18, 500, 1.2, "#0e8fa1", [0.4, 0.84]);
}

const love = (c: Ctx, x: number, y: number, s: number) => { const top = y - s * 0.28; c.moveTo(x, y + s * 0.92); c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.86, y - s * 1.12, x, top); c.bezierCurveTo(x + s * 0.86, y - s * 1.12, x + s * 1.5, y - s * 0.1, x, y + s * 0.92); };
export function heart(c: Ctx, f: Format, y: number) {
  sky(c, f, "#fb5650", "#ffb59d"); const x = f.w * 0.8, r = f.w * 0.15;
  rings(c, "#ffd9cc", (k) => love(c, x, y, r * k));
  // A soft shadow on one side and a shine on the other.
  c.save(); c.beginPath(); love(c, x, y, r); c.clip(); c.fillStyle = "#ffc2b1"; c.fillRect(x - r * 2, y - r * 2, r * 4, r * 4); c.fillStyle = "#ffe3d9"; c.beginPath(); love(c, x - r * 0.13, y - r * 0.1, r); c.fill(); c.restore();
  c.strokeStyle = "#ffffff"; c.lineWidth = 13; c.lineCap = "round"; c.beginPath(); c.arc(x - r * 0.42, y - r * 0.18, r * 0.3, Math.PI * 0.95, Math.PI * 1.42); c.stroke();
  for (const [sx, dy, s, turn, a] of [[0.5, 0.0, 30, -0.25, 0.8], [0.42, 0.075, 19, 0.2, 0.6], [0.16, 0.055, 25, 0.25, 0.55], [0.57, 0.105, 22, 0.3, 0.7]]) { c.save(); c.translate(f.w * sx, y + f.h * dy); c.rotate(turn); c.fillStyle = alpha("#ffe3d9", a); c.beginPath(); love(c, 0, 0, s); c.fill(); c.restore(); }
  hills(c, f, "#fb5650", "#ff9a86", "#ff8573"); grass(c, f, "#f4705f", [[0, 0.1, 40, 44], [0, 0.36, 30, 36], [1, 0.62, 44, 46], [1, 0.9, 60, 40]]);
}

function flower(c: Ctx, x: number, y: number, r: number, petal: string, middle: string, turn = 0) {
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + turn; oval(c, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.46, r * 0.32, petal, a); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + turn; line(c, [[x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36], [x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74]], r * 0.035, mix(petal, "#ee4f7d", 0.32)); }
  oval(c, x, y, r * 0.3, r * 0.3, middle); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; oval(c, x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15, r * 0.035, r * 0.035, "#e2982b"); }
}
export function blossom(c: Ctx, f: Format, y: number) {
  sky(c, f, "#ee4f7d", "#ffb7c8"); hills(c, f, "#ee4f7d", "#f98aa8", "#f5749a");
  const stem = (x: number, top: number, bend: number) => { c.strokeStyle = "#c93a68"; c.lineWidth = 11; c.lineCap = "round"; c.beginPath(); c.moveTo(x, top); c.quadraticCurveTo(x + bend, (top + f.h) / 2, x + bend * 0.4, f.h + 20); c.stroke(); const my = top + (f.h - top) * 0.55; leaf(c, x + bend * 0.62, my, 105, -0.6, "#d9487a"); leaf(c, x + bend * 0.62, my + 34, 95, Math.PI + 0.6, "#d9487a"); };
  if (!behind(f, y)) { stem(f.w * 0.84, y, -60); stem(f.w * 0.1, y + f.h * 0.09, 50); stem(f.w * 0.52, y + f.h * 0.17, 30); }
  flower(c, f.w * 0.84, y, 175, "#ffd3de", "#ffcf3f", 0.2); flower(c, f.w * 0.1, y + f.h * 0.09, 105, "#ffc0d0", "#ffdf80", 0.5); flower(c, f.w * 0.52, y + f.h * 0.17, 82, "#ffe3ea", "#ffcf3f");
  flower(c, f.w * 0.24, y + f.h * 0.3, 118, "#ffe3ea", "#ffcf3f", 0.3); flower(c, f.w * 0.94, y + f.h * 0.3, 100, "#ffc9d6", "#ffdf80", 0.1);
  for (const [x, dy, turn] of [[0.63, 0.03, 0.5], [0.58, 0.09, -0.4], [0.36, 0.06, 0.9]]) oval(c, f.w * x, y + f.h * dy, 19, 11, alpha("#ffe3ea", 0.85), turn);
}

export function savanna(c: Ctx, f: Format, y: number) {
  sky(c, f, "#cd6540", "#f6c58d"); const x = f.w * 0.83, r = f.w * 0.13; rings(c, "#ffdca0", (k) => c.arc(x, y, r * k, 0, TAU));
  // Thin bands of cloud across the sun.
  for (const [dx, dy, long] of [[-0.3, 0.3, 1.2], [0.42, 0.52, 1], [-0.55, 0.68, 0.8]]) line(c, [[x + (dx - long / 2) * r, y + dy * r], [x + (dx + long / 2) * r, y + dy * r]], 13, "#f0a96c");
  bird(c, f.w * 0.62, y + 10, 27, "#7d3a24"); bird(c, f.w * 0.55, y + 44, 20, "#7d3a24"); bird(c, f.w * 0.65, y + 56, 17, "#7d3a24");
  hills(c, f, "#b9532f", "#e59a66", "#c9744a"); grass(c, f, "#a9552f", [[0, 0.06, 50, 48], [0, 0.42, 34, 40], [1, 0.58, 46, 50], [1, 0.8, 70, 44], [1, 0.95, 40, 38]]);
  // Flat-topped trees, when no photo would cover them.
  if (behind(f, y)) return;
  const dark = "#8f4329", tree = (tx: number, base: number, k: number) => { const tall = f.h * 0.17 * k; line(c, [[tx, base], [tx + 4 * k, base - tall * 0.5], [tx - 62 * k, base - tall * 0.95]], 17 * k, dark); line(c, [[tx + 4 * k, base - tall * 0.5], [tx + 70 * k, base - tall * 0.95]], 17 * k, dark); oval(c, tx - 52 * k, base - tall, 118 * k, 30 * k, dark); oval(c, tx + 66 * k, base - tall * 1.08, 126 * k, 34 * k, dark); oval(c, tx + 50 * k, base - tall * 1.14, 88 * k, 14 * k, "#ab5836"); oval(c, tx - 66 * k, base - tall * 1.05, 74 * k, 12 * k, "#ab5836"); };
  tree(f.w * 0.46, ground(f, 0, 0.46) + 12, 0.48); tree(f.w * 0.2, f.h * 0.86, 1);
}

/** A leaf with a vein down the middle. */
const leaf = (c: Ctx, x: number, y: number, long: number, turn: number, hex: string) => {
  c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = hex; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(long * 0.25, -long * 0.42, long * 0.8, -long * 0.36, long, 0); c.bezierCurveTo(long * 0.8, long * 0.3, long * 0.25, long * 0.3, 0, 0); c.fill();
  const vein = mix(hex, "#3a2a10", 0.2); line(c, [[long * 0.06, 0], [long * 0.8, 0]], long * 0.03, vein); for (const t of [0.3, 0.5]) { line(c, [[long * t, 0], [long * (t + 0.14), -long * 0.15]], long * 0.022, vein); line(c, [[long * t, 0], [long * (t + 0.14), long * 0.12]], long * 0.022, vein); } c.restore();
};
export function sprout(c: Ctx, f: Format, y: number) {
  sky(c, f, "#7d9632", "#e3e8ab"); const x = f.w * 0.72, base = f.h * 0.9; oval(c, x, y + 30, 235, 235, alpha("#ffffff", 0.13)); oval(c, x, y + 30, 165, 165, alpha("#ffffff", 0.16));
  hills(c, f, "#6d7f2c", "#a9b75c", "#8a6a42"); grass(c, f, "#7f9238", [[0, 0.08, 44, 52], [0, 0.24, 26, 40], [0, 0.4, 60, 46]]);
  // Pebbles in the soil.
  for (const [px, dy, s] of [[0.5, 0.075, 13], [0.62, 0.12, 9], [0.83, 0.09, 12], [0.93, 0.14, 15], [0.56, 0.15, 10], [0.88, 0.05, 8]]) oval(c, f.w * px, f.h * 0.82 + f.h * dy, s * 1.3, s, "#b08c5e");
  c.strokeStyle = "#55701f"; c.lineWidth = 20; c.lineCap = "round"; c.beginPath(); c.moveTo(x, base); c.quadraticCurveTo(x - 26, (base + y) / 2, x, y + 60); c.stroke(); oval(c, x, base + 6, 64, 19, "#6f5232");
  leaf(c, x, y + 66, 215, -0.62, "#dff08a"); leaf(c, x, y + 66, 190, Math.PI + 0.5, "#c4dc62"); leaf(c, x - 10, y + (base - y) * 0.55, 130, -0.4, "#b3cc52");
  // Drops of water.
  for (const [dx, dy, s] of [[-210, 90, 15], [-165, 170, 11], [205, 130, 14]]) { const [px, py] = [x + dx, y + dy]; c.fillStyle = "#e8f6fb"; c.beginPath(); c.moveTo(px, py - s * 2); c.quadraticCurveTo(px + s * 1.5, py, px, py + s); c.quadraticCurveTo(px - s * 1.5, py, px, py - s * 2); c.fill(); }
}

export function leaves(c: Ctx, f: Format, y: number) {
  sky(c, f, "#c98a1e", "#f7e1a8"); hills(c, f, "#c98a1e", "#e4b75a", "#d8a440");
  const sprig = (x: number, base: number, tall: number, lean: number, hex: string) => { const at = (t: number): [number, number] => [x + lean * t * t, base - tall * t]; line(c, Array.from({ length: 11 }, (_, i) => at(i / 10)), 11, hex); for (const t of [0.25, 0.45, 0.65, 0.83]) for (const side of [-1, 1]) leaf(c, ...at(t), tall * 0.24 * (1.25 - t * 0.5), side > 0 ? -0.62 : Math.PI + 0.62, hex); leaf(c, ...at(1), tall * 0.2, -Math.PI / 2 + 0.15, hex); };
  const drift = (spots: number[][]) => { for (const [x, dy, long, turn] of spots) leaf(c, f.w * x, y + f.h * dy, long, turn, "#f3cf7e"); };
  // Behind a photo, only the tops show.
  if (behind(f, y)) { sprig(f.w * 0.7, y + 330, 330, -20, "#a86f12"); sprig(f.w * 0.87, y + 390, 470, 24, "#fbe6b0"); return; }
  drift([[0.52, 0.02, 62, -0.5], [0.38, 0.07, 50, 0.4], [0.62, 0.09, 46, 2.4]]);
  sprig(f.w * 0.8, f.h * 1.02, f.h * 1.02 - y + 60, 40, "#fbe6b0"); sprig(f.w * 0.1, f.h * 1.02, f.h * 0.36, -20, "#a86f12"); sprig(f.w * 0.55, f.h * 1.03, f.h * 0.26, 20, "#b97c15");
}

export function globe(c: Ctx, f: Format, y: number) {
  sky(c, f, "#0f74dd", "#a4d3ff"); const x = f.w * 0.74, r = f.w * 0.23, cy = y + r * 0.72; oval(c, x, cy, r * 1.62, r * 1.62, alpha("#ffffff", 0.1)); oval(c, x, cy, r * 1.3, r * 1.3, alpha("#ffffff", 0.16)); oval(c, x, cy, r, r, "#c3e2ff");
  c.save(); c.beginPath(); c.arc(x, cy, r, 0, TAU); c.clip(); oval(c, x - r * 0.12, cy - r * 0.1, r, r, "#e4f3ff"); c.restore();
  c.strokeStyle = "#5aa8f5"; c.lineWidth = 9; c.beginPath(); for (const k of [0.36, 0.76]) { c.moveTo(x + r * k, cy); c.ellipse(x, cy, r * k, r, 0, 0, TAU); } c.moveTo(x, cy - r); c.lineTo(x, cy + r); c.moveTo(x - r, cy); c.lineTo(x + r, cy);
  for (const s of [-1, 1]) { const half = Math.sqrt(1 - 0.5 ** 2) * r; c.moveTo(x - half, cy + s * r * 0.5); c.lineTo(x + half, cy + s * r * 0.5); } c.stroke();
  // Map pins, joined by a dotted path.
  const pins = [[-0.5, -0.2, 1], [0.12, -0.52, 0.86], [0.56, -0.04, 1]]; c.save(); c.setLineDash([2, 19]); c.strokeStyle = "#ff8a3c"; c.lineWidth = 8; c.lineCap = "round"; c.beginPath(); for (const [i, [px, py]] of pins.entries()) { if (!i) c.moveTo(x + px * r, cy + py * r); else { const [ox, oy] = pins[i - 1]; c.quadraticCurveTo(x + ((px + ox) / 2) * r, cy + (Math.min(py, oy) - 0.2) * r, x + px * r, cy + py * r); } } c.stroke(); c.restore();
  for (const [px, py, k] of pins) { const [ax, ay, s] = [x + px * r, cy + py * r, 29 * k]; c.fillStyle = "#ffb21f"; c.beginPath(); c.arc(ax, ay - s * 1.75, s, Math.PI * 0.86, Math.PI * 2.14); c.lineTo(ax, ay); c.closePath(); c.fill(); oval(c, ax, ay - s * 1.75, s * 0.42, s * 0.42, "#ffffff"); }
  cloud(c, f.w * 0.4, cy - r * 0.02, 62, "#dcefff", "#b9dcff"); hills(c, f, "#0f74dd", "#6cb2f7", "#4d9ff0"); grass(c, f, "#3485dc", [[0, 0.08, 44, 46], [0, 0.3, 36, 38], [1, 0.6, 48, 46], [1, 0.88, 64, 40]]);
}

export function rainbow(c: Ctx, f: Format, y: number) {
  sky(c, f, "#d0423a", "#ffb491"); const x = f.w * 0.7, cy = y + f.h * 0.2, tones = ["#ff8a5c", "#ffb45e", "#ffd77a", "#ffeec2"], foot = f.h;
  for (const [i, tone] of tones.entries()) { c.strokeStyle = tone; c.lineWidth = 47; c.lineCap = "butt"; c.beginPath(); c.arc(x, cy, 300 - i * 46, Math.PI, TAU); c.lineTo(x + 300 - i * 46, foot); c.moveTo(x - 300 + i * 46, cy); c.lineTo(x - 300 + i * 46, foot); c.stroke(); c.strokeStyle = alpha("#ffffff", 0.28); c.lineWidth = 6; c.beginPath(); c.arc(x, cy, 314 - i * 46, Math.PI * 1.08, Math.PI * 1.5); c.stroke(); }
  bird(c, f.w * 0.3, y + 40, 27, "#ffe3d2"); bird(c, f.w * 0.23, y + 84, 20, "#ffe3d2"); bird(c, f.w * 0.37, y + 92, 17, "#ffe3d2");
  hills(c, f, "#d0423a", "#f08a68", mix("#f08a68", "#d0423a", 0.4)); if (!behind(f, y)) { cloud(c, x - 236, cy + 24, 112, "#fff3ea", "#ffd3bd"); cloud(c, x + 226, cy + 70, 126, "#fff3ea", "#ffd3bd"); }
  grass(c, f, "#cc5441", [[0, 0.08, 46, 46], [0, 0.28, 74, 38], [1, 0.6, 175, 42]]);
}
