import type { Format, FormatId } from "./types.ts";

/** A post is 650 by 825 pixels. Instagram's grid is 3:4, so the sides lose about 26 units there. The margins allow for that. */
export const FORMATS: Record<FormatId, Format> = {
  portrait: { id: "portrait", label: "Post", hint: "650 by 825 pixels", w: 1080, h: (1080 * 825) / 650, safe: { top: 66, right: 60, bottom: 62, left: 60 }, post: 650 / 1080, scale: (650 * 3) / 1080 },
  square: { id: "square", label: "Square", hint: "1:1", w: 1080, h: 1080, safe: { top: 54, right: 56, bottom: 52, left: 56 }, scale: 2 },
  // Instagram puts its own buttons over the top and bottom of a story.
  story: { id: "story", label: "Story or Reel cover", hint: "9:16", w: 1080, h: 1920, safe: { top: 256, right: 64, bottom: 330, left: 64 }, scale: 2 },
  poster: { id: "poster", label: "Poster", hint: "Letter paper", w: 1080, h: 1398, safe: { top: 70, right: 64, bottom: 64, left: 64 }, scale: 2550 / 1080 },
};
export const isFormat = (id: unknown): id is FormatId => typeof id === "string" && Object.hasOwn(FORMATS, id);
/** Pixel size of an export. */
export const pixels = (f: Format, scale = f.scale) => ({ w: Math.round(f.w * scale), h: Math.round(f.h * scale) });
/** Headlines end by this share of the height, so they always sit at the top. */
export const HEADLINE_ENDS: Record<FormatId, number> = { portrait: 0.4, square: 0.46, story: 0.42, poster: 0.4 };
