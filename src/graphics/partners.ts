import { isDark, mix } from "./palettes.ts";
import type { Palette } from "./types.ts";

/**
 * The other colors a background is drawn with, so no graphic is one color from top to bottom.
 * `sky` is what the color fades into below the words, `land` is a different color for the main shapes, `deep` is the closest and darkest shape, and `spark` is for the sun and other small bright things.
 */
export type Partners = { sky: string; land: string; deep: string; spark: string };
const q = (sky: string, land: string, deep: string, spark: string): Partners => ({ sky, land, deep, spark });
const ON_DARK: Record<string, Partners> = {
  "bright-sky": q("#a5ecf2", "#12a07e", "#0a5a72", "#ffd23d"), tangerine: q("#ffd257", "#c92a62", "#6d1d63", "#ffe58a"), watermelon: q("#ffb347", "#8e2fa3", "#4c1d7c", "#ffdb4d"), "bright-coral": q("#ffc14f", "#b8286f", "#5c1d68", "#ffe06b"),
  turquoise: q("#ffe08a", "#0b66b0", "#142f74", "#ffcb3d"), "bright-lavender": q("#ffb3cd", "#4a5be0", "#2a2f92", "#ffd866"), grass: q("#e4ee6a", "#00827f", "#0c4c68", "#ffd23d"), periwinkle: q("#ffb9d2", "#1c86c8", "#22358f", "#ffd866"),
  midnight: q("#b06ae0", "#1d59ab", "#0a1238", "#ffbf66"), royal: q("#d08cf0", "#0b86a5", "#0d2a78", "#ffd866"), emerald: q("#ecd566", "#0c6485", "#0a3355", "#ffcb3d"), magenta: q("#ffa64f", "#7430a4", "#401869", "#ffdb4d"), plum: q("#ff8fae", "#4442b0", "#221a5e", "#ffc766"),
};
const ON_PALE: Record<string, Partners> = {
  morning: q("#fff0cf", "#8edac4", "#4fa6e3", "#ffc02e"), mint: q("#fff2bf", "#8ccff2", "#4cb98a", "#ffb92e"), "peach-cream": q("#ffcbd9", "#cda9f0", "#f28a66", "#ffb52e"), "soft-lavender": q("#ffdbe4", "#a5b7fa", "#ec8fc0", "#ffb84d"), blush: q("#ffe8b8", "#c6a6f3", "#f2709a", "#ffad33"), butter: q("#ffcfb8", "#86d3c4", "#f79566", "#ff8a4d"), sunflower: q("#ffa45c", "#f4633a", "#c22f5c", "#ff5f3d"),
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function hue(hex: string) { const [r, g, b] = rgb(hex), top = Math.max(r, g, b), span = top - Math.min(r, g, b); if (span < 14) return null; return ((top === r ? (g - b) / span : top === g ? 2 + (b - r) / span : 4 + (r - g) / span) * 60 + 360) % 360; }
/** Every other Sunrise color borrows from the nearest one above. */
const near = (p: Palette, from: Record<string, Partners>, bg: (id: string) => string, plain: string) => { const at = hue(p.bg); if (at === null) return from[plain]; const away = (id: string) => { const d = Math.abs((hue(bg(id)) ?? 0) - at); return Math.min(d, 360 - d); }; return from[Object.keys(from).sort((a, b) => away(a) - away(b))[0]]; };
const BG: Record<string, string> = { "bright-sky": "#0b81dc", tangerine: "#e65300", watermelon: "#f22e66", "bright-coral": "#ef4335", turquoise: "#008c84", "bright-lavender": "#9c5fd9", grass: "#208d2b", periwinkle: "#6f6ceb", midnight: "#0b1440", royal: "#1d3cc0", emerald: "#0a654a", magenta: "#cf2370", plum: "#522a6b", morning: "#d4ebff", mint: "#d5f4de", "peach-cream": "#ffe8d6", "soft-lavender": "#f0e0fc", blush: "#ffdde7", butter: "#fff0bd", sunflower: "#ffc91f" };
export function partners(p: Palette): Partners { const id = p.id.split("/")[0], dark = isDark(p), from = dark ? ON_DARK : ON_PALE; return from[id] ?? near(p, from, (i) => BG[i], dark ? "midnight" : "morning"); }
/** The same palette with its light and shadow taken from its partners, for drawings that only know those two. `share` is how far they go. */
export const joined = (p: Palette, light = 0.7, shadow = 0.55): Palette => { const { sky, land } = partners(p); return { ...p, glow: mix(p.glow, sky, light), deep: mix(p.deep, land, isDark(p) ? shadow : shadow * 0.4) }; };
