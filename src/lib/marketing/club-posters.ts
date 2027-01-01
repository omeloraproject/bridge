import { palette, SUGGESTED } from "../../graphics/index.ts";

/** The engine's color that's closest to the one the club picked for its page. */
const START: Record<string, string> = { blue: "blue", green: "vivid-green", plum: "vivid-purple", clay: "vivid-orange", ink: "text" };

/** The color a club's posters start in, and the ones it can pick from. Its own color is always first, so it can go back to it. */
export function posterColors(accent: string) {
  const start = START[accent] ?? START.blue;
  return { start, palettes: [palette(start), ...SUGGESTED.filter((p) => p.id !== start)] };
}
