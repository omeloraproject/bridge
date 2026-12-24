import type { FontRole, Measure } from "./types.ts";

/** `glue` means no space before it: a piece of a long link. */
export type Word = { t: string; hl: boolean; glue?: boolean };
export type Line = { words: Word[]; w: number };
export type Face = { font: FontRole; weight: number; tracking: number };
export type Fitted = { size: number; lines: Line[]; w: number; h: number; ok: boolean };

/** Height of a capital, and how far letters like g hang down, as shares of the size. Trimming to these keeps gaps even. */
export const CAP: Record<FontRole, number> = { display: 0.72, text: 0.72, serif: 0.7 };
const TAIL = 0.21;

const curly = (s: string) => s.replace(/(^|[\s(*])"/g, "$1\u201c").replace(/"/g, "\u201d").replace(/(^|[\s(*\u201c])'(?!\d)/g, "$1\u2018").replace(/'/g, "\u2019");
/** A link people can read and type: no https, and it may break after a slash or a dash. */
export const link = (url: string): Word[] => url.trim().replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").split(/(?<=[/-])/).filter(Boolean).map((t, i) => ({ t, hl: false, glue: i > 0 }));

/** Splits text into words. *Starred words* are highlighted. A lone star is just a star. */
export function words(text: string): Word[] {
  const out: Word[] = [];
  const clean = curly(text.replace(/\s+/g, " ").trim());
  for (const [i, part] of clean.split(/\*([^*]+)\*/).entries()) {
    const list = part.split(" ").filter(Boolean);
    // Punctuation right after a highlight stays on its word.
    if (i % 2 === 0 && out.length && list.length && !/^\s/.test(part)) out[out.length - 1] = { ...out[out.length - 1], t: out[out.length - 1].t + list.shift() };
    out.push(...list.map((t) => ({ t, hl: i % 2 === 1 })));
  }
  return out;
}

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
  /** Room between two words. Highlighted words get more, so the marker doesn't touch its neighbor. */
  gap(a: Word, b: Word, f: Face) { return b.glue ? 0 : this.unit(" ", f) + (f.font === "display" ? 0.03 : 0) + (a.hl !== b.hl ? 0.08 : 0); }
  wrap(list: Word[], f: Face, size: number, width: number): Line[] {
    const lines: Line[] = [];
    let line: Line = { words: [], w: 0 };
    for (const word of list) {
      const w = this.unit(word.t, f) * size, last = line.words[line.words.length - 1], next = last ? line.w + this.gap(last, word, f) * size + w : w;
      if (line.words.length && next > width + 0.5) { lines.push(line); line = { words: [word], w }; } else { line.words.push(word); line.w = next; }
    }
    return line.words.length ? [...lines, line] : lines;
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
    if (lines.length > 1 && lines.length <= 6) {
      let low = o.width * 0.45, high = o.width;
      for (let i = 0; i < 9; i++) { const mid = (low + high) / 2, next = this.wrap(list, f, size, mid); if (next.length === lines.length && next.every((l) => l.w <= mid + 0.5)) high = mid; else low = mid; }
      lines = this.wrap(list, f, size, high);
    }
    return { size, lines, w: Math.max(0, ...lines.map((l) => l.w)), h: this.height(lines, f, size, o.leading), ok };
  }
}
