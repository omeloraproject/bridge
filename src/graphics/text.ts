import type { FontRole, Measure } from "./types.ts";

/** `glue` means no space before it: a piece of a long link. */
export type Word = { t: string; glue?: boolean; /** Had stars around it. */ mark?: boolean };
export type Line = { words: Word[]; w: number };
export type Face = { font: FontRole; weight: number; tracking: number };
export type Fitted = { size: number; lines: Line[]; w: number; h: number; ok: boolean };

/** Height of a capital, and how far letters like g hang down, as shares of the size. Trimming to these keeps gaps even. */
export const CAP: Record<FontRole, number> = { display: 0.72, caps: 0.73, text: 0.72 };
const TAIL = 0.21;

const curly = (s: string) => s.replace(/(^|[\s(*])"/g, "$1\u201c").replace(/"/g, "\u201d").replace(/(^|[\s(*\u201c])'(?!\d)/g, "$1\u2018").replace(/'/g, "\u2019");
/** A link people can read and type: no https, and it may break after a slash or a dash. */
export const link = (url: string): Word[] => url.trim().replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").split(/(?<=[/-])/).filter(Boolean).map((t, i) => ({ t, glue: i > 0 }));

/** Splits text into words. Stars never show: they mark the words a caption draws in color. Punctuation touching a star goes with those words, so a comma is never left alone on a line. */
export const words = (text: string): Word[] => curly(text.replace(/\s+/g, " ").trim()).replace(/([^\s*]*)\*([^*]+)\*([^\s*]*)/g, (whole, a, b, c) => (/^\s|\s$/.test(b) ? whole : `*${a}${b}${c}*`)).split(/(\*[^*]+\*)/)
  .flatMap((part, i) => (i % 2 ? part.slice(1, -1) : part).split(" ").filter(Boolean).map((t): Word => (i % 2 ? { t, mark: true } : { t })));

export class Typesetter {
  private known = new Map<string, number>();
  private measure: Measure;
  constructor(measure: Measure) { this.measure = measure; }
  /** Width at size 1. Letters scale evenly, so each word is measured once. */
  unit(text: string, f: Face) {
    const key = `${f.font}|${f.weight}|${f.tracking}|${text}`;
    let w = this.known.get(key);
    if (w === undefined) this.known.set(key, (w = this.measure(text, f.font, f.weight, f.tracking) / 100));
    return w;
  }
  /** Room before a word. */
  gap(word: Word, f: Face) { return word.glue ? 0 : this.unit(" ", f) + (f.font === "text" ? 0 : 0.03); }
  wrap(list: Word[], f: Face, size: number, width: number): Line[] {
    const lines: Line[] = [];
    let line: Line = { words: [], w: 0 };
    for (const word of list) {
      const w = this.unit(word.t, f) * size, last = line.words[line.words.length - 1], next = last ? line.w + this.gap(word, f) * size + w : w;
      if (line.words.length && next > width + 0.5) { lines.push(line); line = { words: [word], w }; } else { line.words.push(word); line.w = next; }
    }
    return line.words.length ? [...lines, line] : lines;
  }
  /** Breaks a headline into exactly this many lines of similar length. A short line in the middle looks like a mistake, so it counts most. */
  private even(list: Word[], f: Face, size: number, width: number, count: number): Line[] {
    const make = (words: Word[]): Line => ({ words, w: words.reduce((sum, word, i) => sum + (this.unit(word.t, f) + (i ? this.gap(word, f) : 0)) * size, 0) });
    const seen = new Map<string, { cost: number; lines: Line[] } | null>();
    const best = (from: number, left: number): { cost: number; lines: Line[] } | null => {
      const key = `${from}|${left}`; if (seen.has(key)) return seen.get(key)!;
      let found: { cost: number; lines: Line[] } | null = null;
      for (let to = left === 1 ? list.length : from + 1; to <= list.length - left + 1; to++) {
        const line = make(list.slice(from, to)); if (line.w > width + 0.5 && to > from + 1) break;
        const rest = left === 1 ? { cost: 0, lines: [] } : best(to, left - 1); if (!rest || line.w > width + 0.5) continue;
        const slack = 1 - line.w / width, cost = slack ** 2 * (slack > 0.5 && left > 1 && from > 0 ? 3 : 1) + rest.cost; if (!found || cost < found.cost) found = { cost, lines: [line, ...rest.lines] };
      }
      seen.set(key, found); return found;
    };
    return best(0, count)?.lines ?? this.wrap(list, f, size, width);
  }
  height(lines: Line[], f: Face, size: number, leading: number) {
    if (!lines.length) return 0;
    const hangs = lines[lines.length - 1].words.some((w) => /[gjpqy,;()]/.test(w.t));
    return size * (CAP[f.font] + (lines.length - 1) * leading + (hangs ? TAIL : 0.03));
  }
  /** The biggest size that fits, with lines of similar length so no word is left alone at the end. */
  fit(list: Word[], f: Face, o: { width: number; height?: number; max: number; min: number; lines?: number; leading: number }): Fitted {
    let size = o.max, lines: Line[] = [], ok = false;
    for (; ; size = Math.max(o.min, size * 0.965)) {
      lines = this.wrap(list, f, size, o.width);
      ok = lines.length <= (o.lines ?? 99) && lines.every((l) => l.w <= o.width + 0.5) && this.height(lines, f, size, o.leading) <= (o.height ?? Infinity) + 0.5;
      if (ok || size <= o.min) break;
    }
    if (f.font !== "text" && lines.length > 1 && lines.length <= 6) {
      // A slightly smaller headline is worth it when it saves a whole line.
      for (let k = 0.97; ok && k >= 0.89; k -= 0.02) { const less = this.wrap(list, f, size * k, o.width); if (size * k >= o.min && less.length < lines.length && less.every((l) => l.w <= o.width + 0.5)) { size *= k; lines = less; break; } }
      if (lines.every((l) => l.w <= o.width + 0.5)) lines = this.even(list, f, size, o.width, lines.length);
    } else if (lines.length > 1 && lines.length <= 6) {
      let low = o.width * 0.45, high = o.width;
      for (let i = 0; i < 9; i++) { const mid = (low + high) / 2, next = this.wrap(list, f, size, mid); if (next.length === lines.length && next.every((l) => l.w <= mid + 0.5)) high = mid; else low = mid; }
      lines = this.wrap(list, f, size, high);
    }
    return { size, lines, w: Math.max(0, ...lines.map((l) => l.w)), h: this.height(lines, f, size, o.leading), ok };
  }
}
