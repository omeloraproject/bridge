import type { Format, FormatId } from "./types.ts";

/** Instagram shows posts 3:4 in the grid, so the sides of a 4:5 post lose about 34 units. The margins allow for that. */
export const FORMATS: Record<FormatId, Format> = {
  portrait: { id: "portrait", label: "Post", hint: "4:5, best for the feed", w: 1080, h: 1350, safe: { top: 88, right: 84, bottom: 88, left: 84 }, scale: 2 },
  square: { id: "square", label: "Square", hint: "1:1", w: 1080, h: 1080, safe: { top: 76, right: 78, bottom: 76, left: 78 }, scale: 2 },
  // Instagram puts its own buttons over the top and bottom of a story.
  story: { id: "story", label: "Story or Reel cover", hint: "9:16", w: 1080, h: 1920, safe: { top: 260, right: 84, bottom: 330, left: 84 }, scale: 2 },
  poster: { id: "poster", label: "Poster", hint: "Letter paper", w: 1080, h: 1398, safe: { top: 84, right: 84, bottom: 84, left: 84 }, scale: 2550 / 1080 },
};
export const isFormat = (id: unknown): id is FormatId => typeof id === "string" && Object.hasOwn(FORMATS, id);
/** Pixel size of an export. */
export const pixels = (f: Format, scale = f.scale) => ({ w: Math.round(f.w * scale), h: Math.round(f.h * scale) });
