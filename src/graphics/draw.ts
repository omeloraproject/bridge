import { alpha, luminance, mix } from "./palettes.ts";
import type { Format, Palette } from "./types.ts";

/* Small drawing helpers the backgrounds share. */
export type Ctx = CanvasRenderingContext2D;
export function wash(c: Ctx, f: Format, p: Palette, top = p.bg, bottom = p.bg2) { const g = c.createLinearGradient(0, 0, f.w * 0.25, f.h); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g; c.fillRect(0, 0, f.w, f.h); }
export function blob(c: Ctx, x: number, y: number, r: number, hex: string, a: number) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, alpha(hex, a)); g.addColorStop(1, alpha(hex, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
/** A shade just off the background: pattern you notice but can read over. It always moves away from the color of the words. */
export const quiet = (p: Palette, share = 0.1) => { const light = luminance(p.ink) > 0.5, dark = luminance(p.bg) < 0.05; return light && !dark ? mix(p.bg, "#111111", share * 1.1) : mix(p.bg2, light ? "#ffffff" : luminance(p.bg) > 0.75 ? "#262626" : "#ffffff", light ? share : luminance(p.bg) > 0.75 ? share * 0.75 : share * 2.2); };
