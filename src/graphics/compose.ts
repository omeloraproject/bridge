import { FORMATS } from "./formats.ts";
import { layoutById } from "./layouts.ts";
import { color, luminance, palette as findPalette } from "./palettes.ts";
import { fillIn, templateById } from "./templates.ts";
import { Typesetter, link, words, CAP, type Face, type Fitted } from "./text.ts";
import type { BoxNode, Context, Design, Format, LayoutNode, Op, Palette, PhotoNode, Scene, TextNode, Token } from "./types.ts";

type Size = { w: number; h: number };
type Alignment = "start" | "center" | "end";
/** Text this big or bigger is a headline: it shrinks first, and the headline size control moves it. */
const HEADLINE = 64;
const TILT = Math.PI / 180;

/** Works out where everything goes at one text size. Nothing is drawn here. */
class Builder {
  overflow = false;
  crowded: string[] = [];
  private setter: Typesetter;
  private design: Design;
  private ctx: Context;
  private format: Format;
  private p: Palette;
  private required: Set<string>;
  private links: Set<string>;
  private big: number;
  private small: number;
  constructor(o: { setter: Typesetter; design: Design; ctx: Context; format: Format; palette: Palette; required: string[]; links: string[]; big: number; small: number }) {
    this.setter = o.setter; this.design = o.design; this.ctx = o.ctx; this.format = o.format; this.p = o.palette; this.required = new Set(o.required); this.links = new Set(o.links); this.big = o.big; this.small = o.small;
  }
  private words(node: TextNode) { if (node.field && this.links.has(node.field)) return link(this.design.text[node.field] ?? ""); return words(node.value ?? (node.field === "_brand" ? (this.design.signOff ? this.ctx.brand?.name ?? "" : "") : this.design.text[node.field ?? ""] ?? "")); }
  private face(node: TextNode): Face { return { font: node.font, weight: node.weight ?? (node.font === "serif" ? 400 : 600), tracking: node.tracking ?? (node.font === "display" ? -0.045 : node.font === "serif" ? -0.02 : -0.015) }; }
  private leading(node: TextNode) { return node.leading ?? (node.font === "display" ? 1.08 : node.font === "serif" ? 1.1 : 1.36); }
  private fit(node: TextNode, width: number, height?: number): (Fitted & { px: number; py: number }) | null {
    const list = this.words(node); if (!list.length) return null;
    const headline = node.size[0] >= HEADLINE, k = headline ? this.big * Math.min(1.2, Math.max(0.7, this.design.textSize ?? 1)) : this.small;
    const min = node.size[1] * (headline ? 1 : Math.min(1, this.small + 0.12)), max = Math.max(min, node.size[0] * k), box = node.box;
    // Box padding is in ems, so the size and the room depend on each other. Allow for the biggest padding.
    const pad = box ? (box.x ?? 0.6) * max * 2 : 0;
    const f = this.setter.fit(list, this.face(node), { width: width - pad, height, max, min, lines: node.lines, leading: this.leading(node) });
    return { ...f, px: box ? (box.x ?? 0.6) * f.size : 0, py: box ? (box.y ?? 0.42) * f.size : 0 };
  }
  private shown(node: { only?: string[] }) { return !node.only || node.only.includes(this.format.id); }
  private kids(node: BoxNode) { return node.children.filter((c) => this.shown(c)); }
  private pads(node: BoxNode) { const p = node.pad ?? 0; return typeof p === "number" ? [p, p, p, p] : p; }

  /** The room a box needs, or null when it has nothing to show. */
  size(node: LayoutNode, width: number): Size | null {
    if (!this.shown(node)) return null;
    switch (node.k) {
      case "text": { const f = this.fit(node.fill ? { ...node, size: [node.size[1], node.size[1]] } : node, width); return f && { w: Math.min(width, f.w + f.px * 2), h: f.h + f.py * 2 }; }
      case "photo": {
        if (!this.design.photos[node.slot] && !this.required.has(node.slot)) return null;
        const info = this.ctx.photos?.[node.slot];
        if (node.shape === "logo" && info) return { w: Math.min(width, Math.max(150, Math.min(400, (150 * info.w) / info.h))), h: 150 };
        return { w: width, h: node.grow ? node.min ?? 200 : width * (node.ratio ?? 1) };
      }
      case "qr": return this.design.text[node.field] ? { w: node.size, h: node.size } : null;
      case "space": return { w: 0, h: node.h ?? 0 };
      case "rule": return { w: width, h: 3 };
      case "row": {
        const [t, r, b, l] = this.pads(node), cells = this.cells(node, width - l - r);
        return cells.length ? { w: width, h: Math.max(...cells.map((c) => c.h)) + t + b } : null;
      }
      case "col": {
        const [t, r, b, l] = this.pads(node), sizes = this.kids(node).flatMap((c) => { const s = this.size(c, width - l - r); return s ? [{ ...s, space: c.k === "space" }] : []; });
        if (!sizes.some((s) => !s.space)) return null;
        return { w: Math.max(...sizes.map((s) => s.w)) + l + r, h: sizes.reduce((sum, s) => sum + s.h, 0) + (sizes.length - 1) * (node.gap ?? 0) + t + b };
      }
    }
  }
  private cells(node: BoxNode, width: number) {
    const kids = this.kids(node).filter((c) => c.k === "space" || this.size(c, width)), gap = node.gap ?? 0;
    if (!kids.some((c) => c.k !== "space")) return [];
    let left = width - gap * (kids.length - 1);
    const fixed = kids.map((c) => { if (c.grow) return null; const w = c.w ? c.w * width : Math.min(left, this.size(c, left)!.w); left -= w; return w; });
    const share = kids.reduce((s, c) => s + (c.grow ?? 0), 0);
    return kids.map((c, i) => { const w = fixed[i] ?? (left * (c.grow ?? 0)) / share; return { node: c, w, h: this.size(c, w)?.h ?? 0 }; });
  }

  place(node: LayoutNode, x: number, y: number, w: number, h: number, out: Op[], align: Alignment = "start") {
    switch (node.k) {
      case "text": return this.text(node, x, y, w, h, out, align);
      case "photo": return this.photo(node, x, y, w, h, out);
      case "qr": out.push({ op: "qr", x, y, size: Math.min(w, h, node.size), text: this.design.text[node.field] }); return;
      case "rule": out.push({ op: "rect", x, y, w, h: 3, r: 0, fill: this.c(node.color ?? "ink") }); return;
      case "space": return;
      case "row": case "col": return this.box(node, x, y, w, h, out);
    }
  }
  private c(token: Token) { return color(this.p, token); }
  private tilted(turn: number | undefined, x: number, y: number, w: number, h: number, out: Op[], draw: (ops: Op[]) => void) {
    if (!turn) return draw(out);
    const ops: Op[] = []; draw(ops); out.push({ op: "group", turn: turn * TILT, cx: x + w / 2, cy: y + h / 2, ops });
  }
  private box(node: BoxNode, x: number, y: number, w: number, h: number, out: Op[]) {
    this.tilted(node.tilt, x, y, w, h, out, (ops) => {
      if (node.fill || node.line) ops.push({ op: "rect", x, y, w, h, r: node.radius ?? 0, fill: node.fill && this.c(node.fill), line: node.line && this.c(node.line) });
      if (node.ruled) ops.push({ op: "ruled", x, y, w, h, color: "#9fd4f5" });
      const [t, r, b, l] = this.pads(node), ix = x + l, iy = y + t, iw = w - l - r, ih = h - t - b, gap = node.gap ?? 0;
      if (node.k === "row") {
        let at = ix;
        for (const cell of this.cells(node, iw)) {
          const stretch = cell.node.k === "col" || (cell.node.k === "photo" && cell.node.grow && !cell.node.ratio), ch = stretch ? ih : Math.min(cell.h, ih);
          const off = node.align === "end" ? ih - ch : node.align === "start" ? 0 : (ih - ch) / 2;
          this.place(cell.node, at, iy + off, cell.w, ch, ops); at += cell.w + gap;
        }
      } else {
        const kids = this.kids(node).flatMap((c) => { const s = this.size(c, iw); return s ? [{ node: c, ...s }] : []; });
        const share = kids.reduce((s, c) => s + (c.node.grow ?? 0), 0), used = kids.reduce((s, c) => s + c.h, 0) + gap * Math.max(0, kids.length - 1), spare = ih - used;
        if (spare < -2) this.overflow = true;
        let at = iy + (share || spare < 0 ? 0 : node.justify === "center" ? spare / 2 : node.justify === "end" ? spare : 0);
        const align = node.align ?? "start";
        for (const kid of kids) {
          const kh = kid.h + (share && spare > 0 ? (spare * (kid.node.grow ?? 0)) / share : 0);
          const hugs = (kid.node.k === "text" && !!kid.node.box) || kid.node.k === "qr" || (kid.node.k === "photo" && kid.node.shape === "logo") || (kid.node.k === "col" && !!kid.node.fill && !kid.node.grow);
          const kw = hugs ? kid.w : iw, off = align === "center" ? (iw - kw) / 2 : align === "end" ? iw - kw : 0;
          this.place(kid.node, ix + off, at, kw, kh, ops, align); at += kh + gap;
        }
      }
      if (node.tape) ops.push({ op: "tape", x: x + w / 2, y, w: 210, color: this.c("accent"), turn: -0.04 });
    });
  }
  private text(node: TextNode, x: number, y: number, w: number, h: number, out: Op[], inherited: Alignment) {
    const f = this.fit(node, w, node.fill ? h - (node.box ? node.size[0] : 0) : undefined); if (!f) return;
    if (!f.ok) { this.overflow = true; if (node.field) this.crowded.push(node.field); }
    const face = this.face(node), leading = this.leading(node), align = node.align ?? (inherited === "center" ? "center" : inherited === "end" ? "right" : "left");
    this.tilted(node.tilt, x, y, w, h, out, (ops) => {
      if (node.box) ops.push({ op: "rect", x, y, w, h: f.h + f.py * 2, r: (node.box.radius ?? 0.35) * f.size, fill: node.box.fill && this.c(node.box.fill), line: node.box.line && this.c(node.box.line) });
      const room = w - f.px * 2, spare = h - f.h - f.py * 2, top = y + f.py + (node.valign === "center" ? Math.max(0, spare / 2) : node.valign === "bottom" ? Math.max(0, spare) : 0);
      // On a photo, underline with whichever brand color is brightest.
      const stroke = node.color === "white" ? [this.p.accent, this.p.pop, this.p.onAccent].sort((a, b) => luminance(b) - luminance(a))[0] : this.c("accent");
      const ink = this.c(node.color ?? "ink"), under: Op[] = [], over: Op[] = [];
      f.lines.forEach((line, i) => {
        const base = top + f.size * (CAP[node.font] + i * leading), left = x + f.px + (align === "center" ? (room - line.w) / 2 : align === "right" ? room - line.w : 0);
        let at = left; const runs: { hl: boolean; text: string; x: number; w: number }[] = [], spots: { hl: boolean; text: string; x: number; w: number }[] = [];
        const part = (hl: boolean) => { const own = spots.filter((r) => r.hl === hl), end = own[own.length - 1]; return { segs: own.map(({ text, x }) => ({ text, x })), w: end ? end.x + end.w - own[0].x : 0 }; };
        for (const [n, word] of line.words.entries()) {
          if (n) at += this.setter.gap(line.words[n - 1], word, face) * f.size;
          const ww = this.setter.unit(word.t, face) * f.size, last = runs[runs.length - 1];
          if (last && last.hl === word.hl) { last.text += word.t; last.w = at + ww - last.x; } else runs.push({ hl: word.hl, text: word.t, x: at, w: ww });
          spots.push({ hl: word.hl, text: word.t, x: at, w: ww }); at += ww;
        }
        const shared = { op: "text" as const, y: base, size: f.size, ...face }, mark = node.mark ?? "marker";
        for (const r of runs) if (r.hl) {
          // Reach under letters that hang down, so they don't fall off the marker.
          const foot = /[gjpqy]/.test(r.text) ? 0.27 : 0.12;
          if (mark === "marker") under.push({ op: "marker", x: r.x - f.size * 0.08, y: base - f.size * (CAP[node.font] + 0.1), w: r.w + f.size * 0.16, h: f.size * (CAP[node.font] + 0.1 + foot), color: this.c("accent") });
          if (mark === "underline") under.push({ op: "underline", x: r.x, y: base + f.size * 0.1, w: r.w, color: stroke, size: f.size * 0.09 });
        }
        const usual = part(false), special = part(true);
        if (usual.w) over.push({ ...shared, color: ink, ...usual });
        if (special.w) over.push({ ...shared, color: mark === "marker" ? this.c("onAccent") : mark === "color" ? this.c("accent") : ink, ...special });
      });
      ops.push(...under, ...over);
    });
  }
  private photo(node: PhotoNode, x: number, y: number, w: number, h: number, out: Op[]) {
    const use = this.design.photos[node.slot] ?? null, info = this.ctx.photos?.[node.slot], empty = use ? undefined : "Add a photo";
    if (h < 60) this.overflow = true;
    if (node.shape === "logo") { out.push({ op: "photo", slot: node.slot, shape: "logo", x, y, w, h, use, empty }); return; }
    const stand = !!node.stand && !!info?.cutout;
    let [px, py, pw, ph] = [x, y, w, h];
    // Round shapes keep their proportions in the room they get.
    if (node.shape === "circle" || node.shape === "sun") { const s = Math.min(w, h); px = x + (w - s) / 2; py = y + (h - s) / 2; pw = ph = s; }
    if (node.shape === "arch" && node.stand) { pw = Math.min(w, h * 0.86); px = x + (w - pw) / 2; }
    this.tilted(node.tilt, px, py, pw, ph, out, (ops) => {
      if (node.print) {
        const edge = 18, foot = 18; ops.push({ op: "rect", x: px, y: py, w: pw, h: ph, r: 6, fill: "#ffffff" });
        ops.push({ op: "photo", slot: node.slot, shape: "rect", x: px + edge, y: py + edge, w: pw - edge * 2, h: ph - edge - foot, use, empty });
        ops.push({ op: "tape", x: px + pw / 2, y: py + 4, w: Math.min(170, pw * 0.4), color: this.c("accent"), turn: 0.05 });
      } else if (stand) {
        // The shape stops short of the top, so the head and shoulders come out over it.
        const drop = ph * 0.2; ops.push({ op: "shape", shape: node.shape === "circle" ? "arch" : node.shape, x: px, y: py + drop, w: pw, h: ph - drop, fill: this.c("pop") });
        ops.push({ op: "photo", slot: node.slot, shape: "rect", x: x, y: py, w: w, h: ph, use, stand: true });
      } else ops.push({ op: "photo", slot: node.slot, shape: node.shape, x: px, y: py, w: pw, h: ph, use, empty });
    });
  }
}

type Spot = { x: number; y: number; w: number; h: number };
/** Where words, photos and boxes ended up. */
const taken = (ops: Op[]): Spot[] => ops.flatMap((op) =>
  op.op === "group" ? taken(op.ops) : op.op === "text" ? [{ x: Math.min(...op.segs.map((s) => s.x)), y: op.y - op.size * 0.8, w: op.w, h: op.size }] : op.op === "rect" || op.op === "photo" ? [{ x: op.x, y: op.y, w: op.w, h: op.h }] : []);
const hits = (cx: number, cy: number, r: number, b: Spot) => Math.hypot(cx - Math.min(b.x + b.w, Math.max(b.x, cx)), cy - Math.min(b.y + b.h, Math.max(b.y, cy))) < r;

/** Turn a saved design into positions and colors. The same input always gives the same result. */
export function compose(saved: Design, ctx: Context): Scene {
  const template = templateById(saved.template), design: Design = { ...saved, text: fillIn(template, saved.text) };
  const format = FORMATS[design.format], layout = layoutById(design.layout), p = findPalette(design.palette);
  const names = new Map(template.fields.map((f) => [f.id, f.label]));
  const layers = layout.layersBy?.[design.format] ?? layout.layers, setter = new Typesetter(ctx.measure);
  const links = template.fields.filter((f) => f.kind === "url").map((f) => f.id);
  let best: { ops: Op[]; crowded: string[]; ok: boolean } | null = null;
  // Headlines give way first, then everything else.
  search: for (const small of [1, 0.9, 0.8]) for (let big = 1; big >= (small === 1 ? 0.5 : 0.34); big -= 0.04) {
    const b = new Builder({ setter, design, ctx, format, palette: p, required: layout.photos ?? [], links, big, small }), ops: Op[] = [];
    for (const layer of layers) {
      if (layer.k === "backdrop") {
        const use = design.photos[layer.slot] ?? null;
        ops.push({ op: "photo", slot: layer.slot, shape: "rect", x: 0, y: 0, w: format.w, h: format.h, use, empty: use ? undefined : "Add a photo" });
        if (layer.shade !== "none") for (const from of layer.shade === "both" ? (["top", "bottom"] as const) : [layer.shade]) ops.push({ op: "shade", from, strength: layer.strength ?? 0.86 });
      } else {
        const s = layer.area === "full" ? { top: 0, right: 0, bottom: 0, left: 0 } : format.safe;
        b.place(layer.node, s.left, s.top, format.w - s.left - s.right, format.h - s.top - s.bottom, ops);
      }
    }
    best = { ops, crowded: b.crowded, ok: !b.overflow };
    if (best.ok) break search;
  }
  // The shade starts just above the lower block of words, however tall it is.
  const low = Math.min(...taken(best!.ops.filter((o) => o.op === "text" || o.op === "rect")).map((b) => b.y).filter((y) => y > format.h * 0.24));
  for (const op of best!.ops) if (op.op === "shade" && op.from === "bottom") op.reach = Math.min(1, Math.max(0.4, ((format.h - low) / format.h) * 1.32));
  const covered = layers.some((l) => l.k === "backdrop" && design.photos[l.slot]), under: Op[] = [];
  const echo = (template.echo ? design.text[template.echo] : "") || design.text.title || design.text.name || template.name;
  under.push({ op: "background", id: layout.backgrounds.length ? design.background : "plain", echo: words(echo).map((w) => w.t).join(" ") });
  if (!covered && design.decor !== "none" && layout.decor.includes(design.decor)) for (const [i, s] of (layout.spots ?? []).entries())
    // A decoration that would touch the words or a photo is left out. A card sits on top, so it may cover one.
    if (layout.id === "card" || !taken(best!.ops).some((b) => hits(s.x * format.w, s.y * format.h, s.size * format.w * 0.5 + 8, b))) under.push({ op: "decor", id: design.decor, x: s.x * format.w, y: s.y * format.h, size: s.size * format.w, turn: (s.turn ?? 0) * TILT, color: i % 2 ? color(p, "accent") : color(p, "pop") });
  const crowded = [...new Set(best!.crowded)].map((id) => names.get(id) ?? "text");
  const problems = best!.ok ? [] : [crowded.length ? `Shorten the ${crowded.join(" and ").toLowerCase()}, or try another layout.` : "There's more here than this layout can hold. Shorten the text or try another layout."];
  for (const slot of layout.photos ?? []) if (!design.photos[slot]) problems.push("This layout needs a photo.");
  return { format, palette: p, ops: [...under, ...best!.ops], problems };
}
