import type { CardId, CardToken, Palette, Token } from "./types.ts";

/**
 * Sunrise's own colors, copied from @omelora/sunrise/sunrise.css. A test compares the two, so they can't drift apart.
 * `to` is where the background fades, `accent` is for the call to action, `pop` is for drawings.
 */
export type Swatch = { id: string; name: string; hex: string; group: "matte" | "vivid" | "airy" | "deep" | "bright" | "dark" | "light"; to: string; accent: string; pop: string; /** The light in gradients and photos, and the shadow. Worked out from the color when they aren't set. */ glow?: string; deep?: string; /** Not one of Sunrise's own colors, but a softer version of the one named here. */ from?: string; /** A deep shade of the same color, for the words. Pale and yellow backgrounds use it instead of white. */ tone?: string };
const s = (id: string, name: string, hex: string, group: Swatch["group"], to: string, accent: string, pop: string): Swatch => ({ id, name, hex, group, to, accent, pop });
/** Our deep colors. Each one grows out of a Sunrise color, carries white words easily, and comes with its own light and shadow. */
const d = (id: string, name: string, hex: string, from: string, accent: string, pop: string, glow: string, deep: string): Swatch => ({ ...s(id, name, hex, "deep", id, accent, pop), from, glow, deep });
export const DEEP: Swatch[] = [
  d("midnight", "Midnight", "#0b1440", "navy", "sky-edge", "vivid-pink", "#2f4fe0", "#050823"),
  d("royal", "Royal blue", "#1d3cc0", "blue-dark", "white", "sun", "#4d7dff", "#0a1657"),
  d("forest", "Forest", "#10392c", "vivid-green", "sun", "sun", "#23835f", "#061a14"),
  d("emerald", "Emerald", "#0a654a", "vivid-green", "white", "sun", "#1c9d72", "#042a1f"),
  d("sage", "Sage", "#5f7a64", "lime", "forest", "cream", "#8fa98c", "#273b2e"),
  d("burgundy", "Burgundy", "#5a1022", "danger", "cream", "vivid-orange", "#b62140", "#28040d"),
  d("cherry", "Cherry", "#b3132c", "red", "white", "pink", "#ec3f45", "#4b0613"),
  d("burnt", "Burnt orange", "#b2450f", "vivid-orange", "sun", "sun", "#ea7a24", "#4f1705"),
  d("plum", "Plum", "#522a6b", "vivid-purple", "cream", "vivid-pink", "#a764c4", "#250f35"),
  d("lavender", "Muted lilac", "#8869a6", "purple", "plum", "cream", "#c3a3de", "#38224b"),
  d("charcoal", "Slate charcoal", "#262a31", "text", "sun", "sky", "#56606f", "#0f1115"),
  d("night", "Near-black", "#0e0f13", "ink", "white", "sky-edge", "#3b404c", "#050507"),
  d("magenta", "Hot pink", "#cf2370", "vivid-pink", "white", "sun", "#ff6aa6", "#570a31"),
  d("azure", "Open sky", "#1a75b5", "sky", "white", "sun", "#63bdf0", "#07304f"),
];
/** The colors most posts use. White words are easy to read on all of them but yellow, which has deep blue words. */
const v = (id: string, name: string, hex: string, from: string, accent: string, pop: string, glow: string, deep: string): Swatch => ({ ...s(id, name, hex, "vivid", id, accent, pop), from, glow, deep });
export const VIVID: Swatch[] = [
  v("bright-sky", "Bright sky", "#0b81dc", "blue-bright", "sun", "sun", "#5cbcff", "#0550a8"),
  v("tangerine", "Tangerine", "#e65300", "vivid-orange", "sun", "sun", "#ff9a45", "#b03000"),
  v("watermelon", "Watermelon", "#f22e66", "vivid-pink", "sun", "sun", "#ff86a8", "#ad0d45"),
  v("bright-coral", "Bright coral", "#ef4335", "red", "sun", "sun", "#ff9079", "#b01c18"),
  v("turquoise", "Turquoise", "#008c84", "cyan", "sun", "sun", "#38cabd", "#005c60"),
  { ...v("sunflower", "Sunflower", "#ffc91f", "sun", "navy", "vivid-orange", "#ffe58a", "#ffae00"), tone: "#1b2a5e" },
  v("bright-lavender", "Bright lilac", "#9c5fd9", "vivid-purple", "sun", "vivid-pink", "#caa2f5", "#7434ac"),
  v("grass", "Grass", "#208d2b", "vivid-green", "sun", "sun", "#74d05a", "#0d5f2b"),
  v("periwinkle", "Periwinkle", "#6f6ceb", "blue", "sun", "vivid-pink", "#aeabff", "#4340b4"),
];
/** Pale versions of the same colors, for light and airy posts. The words take a deep shade of the color. */
const a = (id: string, name: string, hex: string, from: string, accent: string, pop: string, deep: string, tone: string): Swatch => ({ ...s(id, name, hex, "airy", id, accent, pop), from, glow: "#ffffff", deep, tone });
export const AIRY: Swatch[] = [
  a("morning", "Morning blue", "#d4ebff", "sky", "blue-dark", "sky", "#94cdff", "#0b4a94"),
  a("mint", "Mint", "#d5f4de", "vivid-green", "emerald", "vivid-green", "#94dfab", "#0a5a3c"),
  a("peach-cream", "Peach cream", "#ffe8d6", "orange", "danger", "orange", "#ffbd8c", "#a63003"),
  a("soft-lavender", "Soft lilac", "#f0e0fc", "purple", "vivid-purple", "purple", "#d9b2f3", "#6a2c9b"),
  a("blush", "Blush", "#ffdde7", "pink", "watermelon", "pink", "#ffa5c0", "#b01049"),
  a("butter", "Butter", "#fff0bd", "sun", "navy", "sun", "#ffd95c", "#1b2a5e"),
  a("cloud", "Cloud", "#e6ebff", "blue", "dusk", "sky", "#b3c0ff", "#2c36b4"),
];
/** Flat, matte colors, for the simplest posts. They're softer than the ones above but still cheerful. Yellow and the pale ones take words in a deep shade of the color. */
const m = (id: string, name: string, hex: string, from: string, accent: string, tone?: string): Swatch => ({ ...s(id, name, hex, "matte", id, accent, "matte-yellow"), from, ...(tone ? { tone } : {}) });
export const MATTE: Swatch[] = [
  m("matte-yellow", "Matte yellow", "#f8d36b", "sun", "matte-cocoa", "#43320f"),
  m("matte-sky", "Matte sky", "#3482bd", "sky", "matte-yellow"),
  m("matte-coral", "Matte coral", "#dd5f4c", "red", "matte-yellow"),
  m("matte-teal", "Matte teal", "#23897f", "cyan", "matte-yellow"),
  m("matte-lilac", "Matte lilac", "#9271cc", "vivid-purple", "matte-yellow"),
  m("matte-green", "Matte green", "#418b51", "vivid-green", "matte-yellow"),
  m("matte-pink", "Matte pink", "#d9587e", "vivid-pink", "matte-yellow"),
  m("matte-orange", "Matte orange", "#cf6127", "vivid-orange", "matte-yellow"),
  m("matte-cream", "Matte cream", "#f8eeda", "cream", "matte-coral", "#5a3413"),
  m("matte-ice", "Matte ice", "#d3e6f3", "sky-edge", "matte-denim", "#173f6b"),
  m("matte-mist", "Matte mist", "#e8def6", "purple", "matte-lilac", "#51308a"),
  m("matte-petal", "Matte petal", "#fadfe2", "pink", "matte-pink", "#8f2447"),
  m("matte-leaf", "Matte leaf", "#dcecd6", "vivid-green", "matte-pine", "#1f5136"),
  m("matte-denim", "Matte denim", "#2f5f9e", "blue-dark", "matte-yellow"),
  m("matte-pine", "Matte pine", "#236a5a", "vivid-green", "matte-yellow"),
  m("matte-navy", "Matte navy", "#1d2a4d", "navy", "matte-yellow"),
  m("matte-plum", "Matte plum", "#4b3263", "vivid-purple", "matte-yellow"),
  m("matte-cocoa", "Matte cocoa", "#43320f", "sun", "matte-yellow"),
  // From our New Year post, and a berry to go with it.
  m("new-year-plum", "New Year plum", "#551d5a", "vivid-purple", "matte-yellow"),
  m("berry", "Berry", "#7b2b47", "vivid-pink", "matte-yellow"),
];
export const SUNRISE: Swatch[] = [
  ...MATTE,
  ...VIVID,
  ...AIRY,
  ...DEEP,
  s("red", "Red", "#ff3348", "bright", "vivid-pink", "sun", "sun"),
  s("danger", "Brick", "#b42318", "bright", "danger", "sun", "orange"),
  s("vivid-orange", "Bright orange", "#fb6400", "bright", "red", "ink", "sun"),
  s("orange", "Orange", "#ff7a1a", "bright", "sun", "navy", "red"),
  s("sun", "Sun", "#ffc800", "bright", "sun", "ink", "vivid-orange"),
  s("lime", "Lime", "#9be800", "bright", "lime", "navy", "vivid-green"),
  s("vivid-green", "Green", "#22ab00", "bright", "vivid-green", "sun", "lime"),
  s("cyan", "Cyan", "#00c8f0", "bright", "sky", "navy", "white"),
  s("sky", "Sky", "#1fb0ff", "bright", "blue-bright", "sun", "white"),
  s("blue-bright", "Bright blue", "#0094ff", "bright", "blue", "sun", "cyan"),
  s("blue-bright-dark", "Clear blue", "#0082e6", "bright", "blue", "sun", "cyan"),
  s("blue", "Blue", "#006ecf", "bright", "blue-dark", "sun", "sky"),
  s("blue-dark", "Deep blue", "#0058a8", "bright", "navy", "sun", "sky"),
  s("navy", "Navy", "#10245a", "bright", "blue-dark", "sun", "vivid-pink"),
  s("vivid-purple", "Bright purple", "#a855ff", "bright", "vivid-purple", "sun", "pink"),
  s("purple", "Purple", "#c07bff", "bright", "vivid-purple", "navy", "sun"),
  s("vivid-pink", "Bright pink", "#ff4da7", "bright", "red", "sun", "sun"),
  s("pink", "Pink", "#ff64b8", "bright", "vivid-pink", "sun", "sun"),
  s("ink", "Black", "#111111", "dark", "text", "sun", "vivid-pink"),
  s("text", "Dark gray", "#262626", "dark", "ink", "sun", "sky"),
  s("text-soft", "Charcoal", "#333333", "dark", "text", "pink", "sun"),
  s("muted", "Gray", "#555555", "dark", "text-soft", "sun", "sky"),
  s("placeholder", "Soft gray", "#6b6b6b", "dark", "muted", "sun", "sun"),
  s("border-strong", "Light gray", "#c9cac8", "light", "line", "navy", "vivid-orange"),
  s("line", "Pale gray", "#e8e8e5", "light", "surface", "blue", "vivid-orange"),
  s("surface", "Off-white", "#f5f5f3", "light", "white", "blue", "vivid-orange"),
  s("white", "White", "#ffffff", "light", "surface", "red", "sun"),
  s("cream", "Cream", "#fff8ed", "light", "white", "red", "sun"),
  s("sky-tint", "Pale blue", "#eef8fe", "light", "white", "blue", "sky"),
  s("sky-edge", "Baby blue", "#a9d8f5", "light", "sky-tint", "navy", "white"),
  // The soft colors most posts use. They're softer versions of bright Sunrise colors, just deep enough for a white headline.
  { ...s("lilac", "Lilac", "#bb7aff", "bright", "lilac", "sun", "white"), from: "vivid-purple" },
  { ...s("soft-green", "Soft green", "#48bd1f", "bright", "soft-green", "sun", "white"), from: "vivid-green" },
  { ...s("soft-blue", "Soft blue", "#22a6ff", "bright", "soft-blue", "sun", "white"), from: "blue-bright" },
  { ...s("apricot", "Apricot", "#ff862e", "bright", "apricot", "white", "sun"), from: "orange" },
  { ...s("coral", "Coral", "#fb5650", "bright", "coral", "white", "sun"), from: "red" },
  { ...s("rose", "Rose", "#ee4f7d", "bright", "rose", "white", "sun"), from: "vivid-pink" },
  { ...s("brick", "Warm brick", "#d0423a", "bright", "brick", "sun", "sun"), from: "danger" },
  { ...s("terracotta", "Terracotta", "#cd6540", "bright", "terracotta", "white", "sun"), from: "danger" },
  { ...s("ochre", "Ochre", "#c98a1e", "bright", "ochre", "white", "white"), from: "sun" },
  { ...s("olive", "Olive", "#7d9632", "bright", "olive", "sun", "white"), from: "lime" },
  { ...s("lagoon", "Lagoon", "#0e9fb2", "bright", "lagoon", "sun", "white"), from: "cyan" },
  { ...s("cobalt", "Cobalt", "#0f74dd", "bright", "cobalt", "sun", "white"), from: "blue" },
  { ...s("dusk", "Dusk blue", "#4a5be0", "bright", "dusk", "sun", "white"), from: "navy" },
];
export const swatch = (id: string) => SUNRISE.find((c) => c.id === id);
/** Words are white, dark gray or black. Pale colors and yellow also have a deep shade of their own. */
export const INKS = [{ id: "white", name: "White", hex: "#ffffff" }, { id: "text", name: "Dark gray", hex: "#262626" }, { id: "ink", name: "Black", hex: "#111111" }] as const;

/** The colors words can have on a background. */
export const inksFor = (bg: string): { id: string; name: string; hex: string }[] => { const tone = swatch(bg)?.tone; return tone ? [{ id: "tone", name: "Deep shade", hex: tone }, ...INKS] : [...INKS]; };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const mix = (a: string, b: string, share: number) => { const [x, y] = [rgb(a), rgb(b)]; return `#${x.map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, "0")).join("")}`; };
export const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;
export const luminance = (hex: string) => rgb(hex).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
/** WCAG contrast, 1 to 21. */
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/**
 * How much words must stand out. Our posts put big, heavy white words on sky, pink and orange, which is about 2.4 to 1,
 * so that's the least we allow. Small words on those colors are drawn heavier, or sit on a card.
 */
export const EASY = 2.3;
const usual = (c: Swatch) => (c.tone ? "tone" : better(c.hex));
const better = (hex: string) => (contrast("#ffffff", hex) >= EASY ? "white" : "text");

export const CARDS: { id: CardId; name: string }[] = [{ id: "body", name: "Details" }, { id: "when", name: "Date" }, { id: "name", name: "Name" }, { id: "role", name: "Role" }];
/** Three cards that belong with the background: one light, one deep, one between. They never compete with it. */
const FAMILY: [string[], [string, string, string]][] = [
  [[...VIVID, ...AIRY].map((c) => c.id), ["white", "navy", "white"]], [MATTE.map((c) => c.id), ["white", "navy", "white"]],
  [["midnight", "navy"], ["white", "blue-bright", "sky-edge"]], [["royal", "azure"], ["white", "midnight", "sky-tint"]], [["forest", "emerald"], ["cream", "sun", "white"]], [["sage"], ["cream", "forest", "white"]],
  [["burgundy", "cherry", "burnt", "magenta"], ["cream", "text", "white"]], [["plum", "lavender"], ["white", "midnight", "sky-tint"]], [["charcoal", "night"], ["white", "blue-bright", "line"]],
  [["sky", "cyan", "blue-bright", "blue-bright-dark"], ["white", "blue-dark", "sky-tint"]], [["blue", "blue-dark"], ["white", "navy", "sky-edge"]],
  [["red", "orange"], ["cream", "text", "danger"]], [["vivid-orange"], ["cream", "danger", "sun"]], [["danger"], ["cream", "text", "red"]], [["sun"], ["white", "danger", "vivid-orange"]],
  [["lime"], ["white", "text", "vivid-green"]], [["vivid-green"], ["white", "text", "lime"]], [["vivid-purple", "purple"], ["white", "text", "sky-edge"]], [["vivid-pink", "pink"], ["white", "text", "danger"]],
  [["ink", "text", "text-soft"], ["white", "muted", "line"]], [["muted", "placeholder"], ["white", "ink", "line"]], [["cream", "lilac", "soft-green", "soft-blue", "apricot", "coral", "rose", "brick", "terracotta", "ochre", "olive", "lagoon", "cobalt", "dusk"], ["white", "text", "white"]], [["border-strong", "line", "surface", "white", "sky-tint", "sky-edge"], ["text", "sky", "sun"]],
];
export function cardColors(bg: string): Record<CardId, string> { const [when, name, role] = FAMILY.find(([ids]) => ids.includes(bg))![1]; return { body: when, when, name, role }; }

/**
 * A palette ID is a Sunrise color, or a color with chosen words and accent: "sky", "sky/white", "sky/white/sun".
 * An ID with a part that isn't in Sunrise gives null.
 */
export function readPalette(id: string): Palette | null {
  const [base, ink, accent, more] = id.split("/"), bg = swatch(base); if (!bg || more !== undefined) return null;
  const words = inksFor(bg.id).find((i) => i.id === (ink || usual(bg))), a = swatch(accent || bg.accent), to = swatch(bg.to)!; if (!words || !a) return null;
  // Fade only to a color the words can still be read on.
  const bg2 = contrast(words.hex, to.hex) >= Math.min(EASY, contrast(words.hex, bg.hex)) ? to.hex : bg.hex, soft = mix(words.hex, bg.hex, 0.12), low = Math.min(contrast(soft, bg.hex), contrast(soft, bg2));
  const onAccent = better(a.hex) === "white" ? "#ffffff" : "#262626";
  return { id, name: bg.name, bg: bg.hex, bg2, ink: words.hex, accent: a.hex, onAccent, pop: swatch(bg.pop)!.hex, ...lights(bg, words.id !== "white"), cards: cardHexes(cardColors(bg.id)), bold: low < 4.5 };
}
/** The light and the shadow of a color. On a pale color both stay pale, so dark words can still be read. */
const lights = (c: Swatch, pale: boolean) => ({ glow: c.glow ?? mix(c.hex, "#ffffff", pale ? 0.5 : 0.24), deep: c.deep ?? (pale ? mix(c.hex, "#262626", 0.08) : mix(c.hex, "#0b0b12", 0.6)) });
const cardHexes = (cards: Record<CardId, string>) => Object.fromEntries(Object.entries(cards).map(([id, c]) => [id, swatch(c)!.hex])) as Record<CardId, string>;
/** The same palette with some cards in colors someone chose. */
export const withCards = (p: Palette, chosen: Partial<Record<CardId, string>> = {}): Palette => ({ ...p, cards: { ...p.cards, ...Object.fromEntries(Object.entries(chosen).flatMap(([id, c]) => (swatch(c) ? [[id, swatch(c)!.hex]] : []))) } });
export const paletteId = (o: { bg: string; ink?: string; accent?: string }) => [o.bg, o.ink ?? "", o.accent ?? ""].join("/").replace(/\/+$/, "");
export const paletteParts = (id: string) => { const [bg, ink, accent] = id.split("/"), c = swatch(bg) ?? SUNRISE[0]; return { bg: c.id, ink: ink || usual(c), accent: accent || c.accent }; };
/** One ready-made palette for each Sunrise color. */
export const PALETTES: Palette[] = SUNRISE.map((c) => readPalette(c.id)!);
/** How often automatic looks use each kind of color: half bright, a quarter light, and an eighth each medium and dark. */
export const MOODS = { bright: MATTE.slice(0, 8).map((c) => c.id), light: MATTE.slice(8, 13).map((c) => c.id), medium: ["matte-denim", "matte-pine"], dark: ["matte-navy", "matte-plum", "new-year-plum", "berry"] } as const;
export type Mood = keyof typeof MOODS;
export const FEED_MIX: Mood[] = ["bright", "light", "bright", "medium", "bright", "light", "bright", "dark"];
/** The ones automatic looks choose from. Every other color can still be picked by hand. */
export const SUGGESTED = Object.values(MOODS).flat().map((id) => readPalette(id)!);
export const palette = (id: string) => readPalette(id) ?? PALETTES[0];
export const isDark = (p: Palette) => luminance(p.bg) < luminance(p.ink);

const PAPER = { paper: "#fff8ed", paperInk: "#262626", paperSoft: "#555555", white: "#ffffff", night: "#111111" };
export function color(p: Palette, token: Token): string {
  if (token === "soft") return p.bold ? p.ink : mix(p.ink, p.bg, 0.12);
  if (token.includes(":")) { const [job, id] = (token as CardToken).split(":") as ["card" | "on", CardId], hex = p.cards[id]; return job === "card" ? hex : better(hex) === "white" ? "#ffffff" : "#262626"; }
  // Decoration behind words. Close enough to the background that the words stay readable.
  // The colored words in a caption on a photo: a light version of the background color, so they stand out from the white ones.
  if (token === "mark") return luminance(p.bg) > 0.72 ? mix(p.accent, "#ffffff", 0.55) : luminance(p.bg) > 0.45 ? p.bg : mix(p.bg, "#ffffff", luminance(p.bg) < 0.06 ? 0.7 : 0.55);
  if (token === "tint") return mix(p.bg, p.pop, 0.42);
  return token in PAPER ? PAPER[token as keyof typeof PAPER] : p[token as keyof Omit<Palette, "id" | "name" | "bold" | "cards">] as string;
}
