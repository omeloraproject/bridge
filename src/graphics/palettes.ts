import type { Palette, Token } from "./types.ts";

/**
 * A rebrand starts here. Each palette has to pass the contrast checks in tests/graphics.test.ts.
 * bg and bg2 are the two ends of the background. ink is the words on it.
 */
export const PALETTES: Palette[] = [
  { id: "sunrise", name: "Sunrise", bg: "#ff8a3d", bg2: "#ffc24b", ink: "#2b1045", accent: "#2b1045", onAccent: "#ffd66b", pop: "#ff5a5f" },
  { id: "midnight", name: "Midnight", bg: "#10245a", bg2: "#1b3a8f", ink: "#fff8ed", accent: "#ffc800", onAccent: "#10245a", pop: "#ff7a1a" },
  { id: "sky", name: "Morning sky", bg: "#7fd0ff", bg2: "#c9edff", ink: "#0b1f57", accent: "#0b1f57", onAccent: "#ffffff", pop: "#ffc800" },
  { id: "marigold", name: "Marigold", bg: "#ffc800", bg2: "#ffdd55", ink: "#10245a", accent: "#10245a", onAccent: "#ffdd55", pop: "#ff6a3d" },
  { id: "coral", name: "Coral", bg: "#b01f38", bg2: "#b9283c", ink: "#fff8ed", accent: "#ffd98a", onAccent: "#5c0a1c", pop: "#ff8a5c" },
  { id: "forest", name: "Forest", bg: "#0c4634", bg2: "#12604a", ink: "#fff8ed", accent: "#c6f26b", onAccent: "#0c4634", pop: "#ffc24b" },
  { id: "lime", name: "New leaf", bg: "#c6f26b", bg2: "#e2fa9f", ink: "#0c3a2b", accent: "#0c4634", onAccent: "#e2fa9f", pop: "#ff8fc7" },
  { id: "grape", name: "Grape", bg: "#4a1fa3", bg2: "#6430c9", ink: "#ffffff", accent: "#ffb8e2", onAccent: "#35107d", pop: "#ffc800" },
  { id: "blush", name: "Blush", bg: "#ffc9e3", bg2: "#ffe3f0", ink: "#4d0a35", accent: "#b3175f", onAccent: "#ffffff", pop: "#ff8a3d" },
  { id: "paper", name: "Paper", bg: "#fff6e8", bg2: "#fffdf8", ink: "#10245a", accent: "#ff8a3d", onAccent: "#2b1045", pop: "#1fb0ff" },
];
export const palette = (id: string) => PALETTES.find((p) => p.id === id) ?? PALETTES[0];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const mix = (a: string, b: string, share: number) => { const [x, y] = [rgb(a), rgb(b)]; return `#${x.map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, "0")).join("")}`; };
export const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;
export const luminance = (hex: string) => rgb(hex).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
/** WCAG contrast, 1 to 21. */
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const isDark = (p: Palette) => luminance(p.bg) < luminance(p.ink);

const PAPER = { paper: "#fffaf0", paperInk: "#1b1b2f", paperSoft: "#4b4b5e", white: "#ffffff", night: "#0d0d18" };
export function color(p: Palette, token: Token): string {
  if (token === "soft") return mix(p.ink, p.bg, 0.12);
  // Decoration behind words. Close enough to the background that the words stay readable.
  if (token === "tint") return mix(p.bg, p.pop, 0.42);
  return token in PAPER ? PAPER[token as keyof typeof PAPER] : p[token as keyof Omit<Palette, "id" | "name">];
}
