import { FORMATS, HEADLINE_ENDS } from "./formats.ts";
import { layoutById } from "./layouts.ts";
import { backgroundById } from "./backgrounds.ts";
import { color, palette as findPalette, withCards } from "./palettes.ts";
import { restyled } from "./parts.ts";
import { sunColor } from "./simple.ts";
import { fillIn, templateById } from "./templates.ts";
import { Typesetter, link, words, CAP, type Face, type Fitted } from "./text.ts";
import type { BoxNode, Context, Design, Format, Layer, LayoutNode, Op, Palette, PhotoInfo, PhotoNode, PhotoUse, Scene, TextNode, Token } from "./types.ts";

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
  /** Headlines and names can switch between the two headline fonts. */
  private font(node: TextNode) { return this.design.heading && node.font !== "text" && ["title", "name"].includes(node.field ?? "") ? this.design.heading : node.font; }
  private words(node: TextNode) { const list = this.read(node); return this.font(node) === "caps" ? list.map((w) => ({ ...w, t: w.t.toUpperCase() })) : list; }
  private read(node: TextNode) { if (node.field && this.links.has(node.field)) return link(this.design.text[node.field] ?? ""); return words(node.value ?? (node.field === "_brand" ? (this.design.signOff ? this.ctx.brand?.name ?? "" : "") : this.design.text[node.field ?? ""] ?? "")); }
  private face(node: TextNode): Face { const font = this.font(node), weight = font === "caps" ? 900 : font === "display" ? Math.max(node.font === "display" ? 600 : 700, node.weight ?? 600) : node.weight ?? 600, light = this.p.bold && node.font === "text" && ["ink", "soft"].includes(node.color ?? "ink"); return { font, weight: light ? Math.max(600, weight) : weight, tracking: node.tracking ?? (font === "display" ? -0.045 : font === "caps" ? -0.04 : -0.015) }; }
  private leading(node: TextNode) { const font = this.font(node); return node.leading ?? (font === "display" ? 1.08 : font === "caps" ? 1 : 1.36); }
  private fit(node: TextNode, whole: number, height?: number): (Fitted & { px: number; py: number }) | null {
    const list = this.words(node); if (!list.length) return null; const width = whole * (node.wide ?? 1);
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
          const hugs = (kid.node.k === "text" && !!kid.node.box) || kid.node.k === "qr" || (kid.node.k === "photo" && kid.node.shape === "logo") || (kid.node.k === "col" && !!(kid.node.fill || kid.node.line) && !kid.node.grow);
          const kw = hugs ? kid.w : iw, off = align === "center" ? (iw - kw) / 2 : align === "end" ? iw - kw : 0;
          this.place(kid.node, ix + off, at, kw, kh, ops, align); at += kh + gap;
        }
      }
    });
  }
  private text(node: TextNode, x: number, y: number, w: number, h: number, out: Op[], inherited: Alignment) {
    const f = this.fit(node, w, node.fill ? h - (node.box ? node.size[0] : 0) : undefined); if (!f) return;
    // A headline that runs past the top part of the graphic is too big.
    if (!f.ok || (node.top && y + f.h > this.format.h * HEADLINE_ENDS[this.format.id])) { this.overflow = true; if (node.field) this.crowded.push(node.field); }
    const face = this.face(node), leading = this.leading(node), align = node.align ?? (inherited === "center" ? "center" : inherited === "end" ? "right" : "left");
    this.tilted(node.tilt, x, y, w, h, out, (ops) => {
      if (node.box) ops.push({ op: "rect", x, y, w, h: f.h + f.py * 2, r: (node.box.radius ?? 0.35) * f.size, fill: node.box.fill && this.c(node.box.fill), line: node.box.line && this.c(node.box.line) });
      const room = w - f.px * 2, spare = h - f.h - f.py * 2, top = y + f.py + (node.valign === "center" ? Math.max(0, spare / 2) : node.valign === "bottom" ? Math.max(0, spare) : 0);
      const ink = this.c(node.color ?? "ink");
      f.lines.forEach((line, i) => {
        const base = top + f.size * (CAP[face.font] + i * leading), left = x + f.px + (align === "center" ? (room - line.w) / 2 : align === "right" ? room - line.w : 0);
        let at = left; const segs: { text: string; x: number }[] = [];
        for (const [n, word] of line.words.entries()) { if (n) at += this.setter.gap(word, face) * f.size; segs.push({ text: word.t, x: at }); at += this.setter.unit(word.t, face) * f.size; }
        const mark = node.mark && this.c(node.mark), run = (color: string, on: (i: number) => boolean) => { const some = segs.filter((_, i) => on(i)); if (some.length) { const last = some[some.length - 1]; ops.push({ op: "text", y: base, size: f.size, ...face, color, segs: some, w: last.x + this.setter.unit(last.text, face) * f.size - some[0].x }); } };
        if (mark && line.words.some((word) => word.mark)) { run(ink, (i) => !line.words[i].mark); run(mark, (i) => !!line.words[i].mark); }
        else if (segs.length) ops.push({ op: "text", y: base, size: f.size, ...face, color: ink, segs, w: at - segs[0].x });
      });
    });
  }
  private photo(node: PhotoNode, x: number, y: number, w: number, h: number, out: Op[]) {
    const use = this.design.photos[node.slot] ?? null, tone = node.shape === "logo" ? undefined : this.design.tone; if (h < 60) this.overflow = true;
    // A cut-out has no frame. It stands on the bottom edge, as wide as the graphic.
    if (node.stand && this.ctx.photos?.[node.slot]?.cutout) { out.push({ op: "photo", slot: node.slot, shape: "rect", x: this.format.w * -0.04, y, w: this.format.w * 1.08, h: this.format.h * 1.035 - y, use, tone, stand: true, rim: !backgroundById(this.design.background).simple }); return; }
    // A torn strip or a plain band runs past both sides.
    if (node.across) { const past = node.shape === "torn" ? 40 : 0; this.tilted(node.tilt, 0, y, this.format.w, h, out, (ops) => ops.push({ op: "photo", slot: node.slot, shape: node.shape, x: -past, y, w: this.format.w + past * 2, h, use, tone, empty: use ? undefined : "Add a photo" })); return; }
    // Torn paper covers the rest of the graphic, a little crooked.
    if (node.bleed !== undefined && node.shape === "torn") { const top = Math.max(y, this.format.h * node.bleed), lift = this.format.w * 0.5 * Math.sin(Math.abs(node.tilt ?? 0) * TILT); this.tilted(node.tilt, 0, top, this.format.w, this.format.h - top, out, (ops) => ops.push({ op: "photo", slot: node.slot, shape: "torn", x: -60, y: top + lift, w: this.format.w + 120, h: this.format.h - top + 60, use, tone, empty: use ? undefined : "Add a photo" })); return; }
    // Any other photo runs edge to edge down to the bottom, and its top fades into the background.
    if (node.bleed !== undefined) { const top = Math.max(y, this.format.h * node.bleed); out.push({ op: "photo", slot: node.slot, shape: node.shape === "curve" ? "curve" : "rect", x: 0, y: top, w: this.format.w, h: this.format.h - top, use, tone, fade: node.shape === "curve" ? undefined : this.format.h * 0.13, empty: use ? undefined : "Add a photo" });
      const pic = this.ctx.photos?.[node.slot], cut = node.pop ? this.ctx.photos?.[node.pop] : undefined; if (use && pic && cut?.cutout && this.design.photos[node.pop!] && Math.abs(cut.w / cut.h / (pic.w / pic.h) - 1) < 0.01) out.push({ op: "photo", slot: node.pop!, shape: "rect", x: 0, y: top, w: this.format.w, h: this.format.h - top, use, tone, over: { slot: node.slot, top: y } }); return; }
    const info = node.whole ? this.ctx.photos?.[node.slot] : undefined;
    if (info) { const k = Math.min(w / info.w, h / info.h), [pw, ph] = [info.w * k, info.h * k]; [x, y, w, h] = [x + (w - pw) / 2, y + (h - ph) / 2, pw, ph]; }
    this.tilted(node.tilt, x, y, w, h, out, (ops) => ops.push({ op: "photo", slot: node.slot, shape: node.shape, x, y, w, h, use, tone, empty: use ? undefined : "Add a photo" }));
  }
}

/** The same photo twice in one graphic looks like a mistake, so only the first one counts. */
export function distinct(photos: Record<string, PhotoUse>) { const seen = new Set<string>(); return Object.fromEntries(Object.entries(photos).filter(([, u]) => !seen.has(u.asset) && !!seen.add(u.asset))); }

/** How far a symbol reaches above its middle, with a little air. */
export const SYMBOL_ROOM = 195;

/** Photos under the words get at least the part of the graphic below this. */
const REST = 0.6;
/** The lowest point of the words and cards. */
const ends = (ops: Op[]): number => Math.max(0, ...ops.map((o) => (o.op === "text" ? o.y + o.size * 0.24 : o.op === "rect" ? o.y + o.h : o.op === "group" ? ends(o.ops) : 0)));
/** Where the shade behind words on a full photo stops and starts again. Words split at the widest gap between lines. */
function shadeFor(ops: Op[], h: number) {
  const lines = ops.flatMap((o) => (o.op === "text" ? [[o.y - o.size, o.y + o.size * 0.24]] : [])).sort((a, b) => a[0] - b[0]); let at = lines.length, widest = h * 0.12;
  for (let i = 1; i < lines.length; i++) { const gap = lines[i][0] - lines[i - 1][1]; if (gap > widest) { widest = gap; at = i; } }
  const top = Math.max(0, ...lines.slice(0, at).map((l) => l[1])); return { top, gone: Math.min(h, top + h * 0.26), bottom: at < lines.length ? lines[at][0] : h };
}

/**
 * Keeps what matters in a full photo out from under the words. If its focus point would land there, the photo starts lower
 * and its top fades into the color above it.
 */
function uncover(o: Extract<Op, { op: "photo" }>, pic: PhotoInfo | undefined, h: number) {
  if (!pic || !o.shade) return; const { top, bottom } = o.shade, middle = o.use?.y ?? 0.42, focus = o.use?.y ?? 0.34, zoom = Math.min(3, Math.max(1, o.use?.zoom ?? 1)), wanted = top + (Math.min(bottom, h) - top) * 0.32;
  const lands = (from: number) => { const tall = h - from, part = Math.min(1, tall / (Math.max(o.w / pic.w, tall / pic.h) * zoom * pic.h)), start = Math.min(1 - part, Math.max(0, middle - part / 2)); return from + ((focus - start) / part) * tall; };
  let from = 0; while (from < top && lands(from) < wanted) from += 6; if (from < 6) return;
  o.y = from; o.h = h - from; o.fade = Math.min(h * 0.24, Math.max(h * 0.06, (lands(from) - from) * 0.62)); o.shade.gone = Math.max(top + h * 0.1, Math.min(o.shade.gone, from + o.fade));
}

/** Turn a saved design into positions and colors. The same input always gives the same result. */
export function compose(saved: Design, ctx: Context): Scene {
  const template = templateById(saved.template), photos = distinct(saved.photos), layout = layoutById(saved.layout), design: Design = { ...saved, photos, tone: saved.tone ?? layout.tones?.[0], text: fillIn(template, saved.text) };
  const format = FORMATS[design.format], p = withCards(findPalette(design.palette), design.cards);
  const names = new Map(template.fields.map((f) => [f.id, f.label]));
  // Some posts, and our snow painting, look best with the words in the middle. Headlines on the painting are always white.
  const painted = !!backgroundById(design.background).centered, centered = painted || (template.centered ? design.align !== "left" : design.align === "center" && layout.middle), middle = (l: Layer): Layer => (centered && l.k === "content" && !l.at && l.node.k === "col" ? { ...l, node: { ...l.node, align: "center", children: l.node.children.map((c) => (c.k === "text" && c.field === "title" && painted ? { ...c, color: "white" } : c.k === "text" && c.field === "label" && template.centered ? { ...c, box: { line: "ink", x: 0.6, y: 0.5, radius: 0.5 } } : c.k === "col" ? { ...c, align: "center" as const } : c)) } } : l);
  const layers = restyled(layout.layersBy?.[design.format] ?? layout.layers, design.styles).map(middle), setter = new Typesetter(ctx.measure);
  const links = template.fields.filter((f) => f.kind === "url").map((f) => f.id);
  const needed = new Set(layout.photos ?? []);
  /** A photo at an exact place, or at a place in the room left under the words. A cut-out stands on the bottom of its area, and any other photo fills it. */
  const place = (l: Extract<Layer, { k: "photo" }>, ops: Op[], under: number) => {
    const use = photos[l.slot] ?? null, cutout = !!ctx.photos?.[l.slot]?.cutout; if ((!use && !needed.has(l.slot)) || (l.when && (l.when === "cutout") !== cutout) || (l.without && photos[l.without])) return;
    const from = l.rest ? under : 0, tall = l.rest ? format.h - under : format.h, [x, w] = [l.at[0] * format.w, l.at[2] * format.w], [y, h] = [from + l.at[1] * tall, l.at[3] * tall];
    // A see-through picture can't cover the graphic, so it stands in the lower part instead.
    const op: Op = l.full && cutout ? { op: "photo", slot: l.slot, shape: "rect", x: format.w * -0.04, y: format.h * 0.45, w: format.w * 1.08, h: format.h * 0.57, use, tone: design.tone, stand: true }
      : { op: "photo", slot: l.slot, shape: l.shape ?? "rect", x, y, w, h, use, tone: design.tone, ...(l.full && l.caption !== "none" ? { shade: { top: 0, gone: 0, bottom: format.h, ...(l.local ? { side: 1 } : {}), ...(l.caption === "dark" ? { dark: true } : {}) } } : {}), ...(cutout && !["circle", "torn", "print"].includes(l.shape ?? "") ? { lean: l.lean, stand: true, rim: l.rest && !backgroundById(design.background).simple } : { empty: use ? undefined : "Add a photo" }) };
    ops.push(l.tilt ? { op: "group", turn: l.tilt * TILT, cx: x + w / 2, cy: y + h / 2, ops: [op] } : op);
  };
  /** Photos around a sun. It's as big as the room under the words allows, and false when that's too small for faces. */
  const fan = (slots: string[], ops: Op[], under: number) => {
    const shown = slots.filter((s) => photos[s] || needed.has(s)), w = format.w, cx = w / 2, cy = format.h + w * 0.01, outer = Math.min(w * 0.74, cy - under), inner = outer * 0.2375, gap = w * 0.013, step = Math.PI / shown.length;
    for (const [i, slot] of shown.entries()) {
      const from = Math.PI + i * step, to = from + step, xs: number[] = [], ys: number[] = [];
      // The box around the part that shows, so a photo covers all of it and nothing more.
      for (let t = 0; t <= 40; t++) for (const r of [inner, outer]) { const a = from + (step * t) / 40; xs.push(Math.min(w, Math.max(0, cx + Math.cos(a) * r))); ys.push(Math.min(format.h, cy + Math.sin(a) * r)); }
      // A slice that runs off the side is tallest right at the edge.
      for (const edge of [0, w]) { const a = Math.atan2(-Math.sqrt(Math.max(0, outer ** 2 - cx ** 2)), edge - cx) + Math.PI * 2; if (outer > cx && a > from && a < to) ys.push(cy + Math.sin(a) * outer); }
      const [x, y] = [Math.min(...xs), Math.min(...ys)], use = photos[slot] ?? null;
      ops.push({ op: "photo", slot, shape: "wedge", x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, use, tone: design.tone, wedge: { cx, cy, outer, inner: inner + gap, from, to, gap }, empty: use ? undefined : "Add a photo" });
    }
    ops.push({ op: "rect", x: cx - inner, y: cy - inner, w: inner * 2, h: inner * 2, r: inner, fill: sunColor(p) }); return outer >= w * 0.56;
  };
  let best: { ops: Op[]; crowded: string[]; ok: boolean } | null = null;
  // Headlines give way first, then everything else.
  search: for (const small of [1, 0.9, 0.8]) for (let big = 1; big >= (small === 1 ? 0.5 : 0.34); big -= 0.04) {
    const b = new Builder({ setter, design, ctx, format, palette: p, required: layout.photos ?? [], links, big, small }), words: Op[] = [], behind: Op[] = []; let under = 0;
    for (const layer of layers) if (layer.k === "content") {
      const [ax, ay, aw, ah] = layer.at ?? [0, 0, 1, 1], s = layer.area === "full" ? { top: 0, right: 0, bottom: 0, left: 0 } : format.safe, ops: Op[] = [];
      b.place(layer.node, ax * format.w + s.left, ay * format.h + s.top, aw * format.w - s.left - s.right, ah * format.h - s.top - s.bottom, ops); words.push(...ops); if (!layer.foot) under = Math.max(under, ends(ops));
    }
    under += format.h * 0.028;
    for (const layer of layers) if (layer.k === "sun") { const ok = fan(layer.slots, behind, under); if (!ok) b.overflow = true; }
    for (const layer of layers) if (layer.k === "photo") { if (layer.rest && under > format.h * REST) b.overflow = true; place(layer, behind, under); }
    best = { ops: [...behind, ...words], crowded: b.crowded, ok: !b.overflow };
    if (best.ok) break search;
  }
  // A symbol rises from behind a framed photo. It peeks over people standing at the bottom. Without a photo, it goes in the open lower half. It stays below any words that reach its side.
  const framed = best!.ops.flatMap((o) => (o.op === "photo" && !o.stand ? [o.y] : [])), wordy = best!.ops.flatMap((o) => (o.op === "text" && o.y < format.h * 0.5 && o.segs[0].x + o.w > format.w * 0.66 ? [o.y + SYMBOL_ROOM] : []));
  const standing = best!.ops.some((o) => o.op === "photo" && o.stand);
  const symbol = framed.length || standing ? Math.max(Math.min(format.h * (standing ? 0.51 : 0.62), ...framed.map((y) => y - 26)), ...wordy) : format.h * 0.62;
  for (const o of best!.ops) if (o.op === "photo" && o.shade?.dark) o.shade = { top: 0, gone: 0, bottom: Math.min(format.h, ...best!.ops.flatMap((t) => (t.op === "text" ? [t.y - t.size] : []))), dark: true };
    else if (o.op === "photo" && o.shade) { o.shade = { ...shadeFor(best!.ops, format.h), ...(o.shade.side ? { side: Math.max(...best!.ops.flatMap((t) => (t.op === "text" ? [t.segs[0].x + t.w] : []))) } : {}) }; uncover(o, ctx.photos?.[o.slot], format.h); }
  const last = Math.max(0, ...best!.ops.flatMap((o) => (o.op === "text" && o.y < format.h * 0.72 ? [o.y + o.size * 0.24] : o.op === "rect" && o.y < format.h * 0.6 ? [o.y + o.h] : [])));
  const low = shadeFor(best!.ops.filter((o) => o.op !== "text" || o.color === p.ink), format.h).bottom;
  const under: Op[] = [{ op: "background", id: layout.backgrounds.length ? design.background : "plain", symbol, below: last, ...(low > format.h * 0.55 && low < format.h ? { foot: low } : {}) }];
  const crowded = [...new Set(best!.crowded)].map((id) => names.get(id) ?? "text");
  const problems = best!.ok ? [] : [crowded.length ? `Shorten the ${crowded.join(" and ").toLowerCase()}, or try another layout.` : "There's more here than this layout can hold. Shorten the text or try another layout."];
  for (const slot of layout.photos ?? []) if (!photos[slot]) problems.push(saved.photos[slot] ? "That photo is already in this graphic. Pick a different one." : "This layout needs a photo.");
  return { format, palette: p, ops: [...under, ...best!.ops], problems };
}
