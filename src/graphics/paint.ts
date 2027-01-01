import QR from "qrcode";
import { backgroundById, type Ctx } from "./backgrounds.ts";
import { grain, GRAIN, treat, type Blank } from "./photos.ts";
import { alpha, isDark, luminance } from "./palettes.ts";
import { lifted, PAPER, tornPath } from "./textures.ts";
import type { FontRole, Measure, Op, PhotoInfo, Scene, Wedge } from "./types.ts";

/** Anything a canvas can draw, with its real size. */
export type Picture = PhotoInfo & { source: CanvasImageSource };
/** The names the fonts were loaded under. Capitals use the text font. Outside a browser, each weight may need a name of its own. */
export type Fonts = Record<Exclude<FontRole, "caps">, string | Record<number, string>>;
export type Pictures = { photos: Record<string, Picture | undefined>; background?: Picture; /** Makes an empty canvas, for working on one photo at a time. */ blank?: Blank };

const familyOf = (fonts: Fonts, font: FontRole, weight: number) => { const f = fonts[font === "caps" ? "text" : font]; return typeof f === "string" ? f : f[weight]; };
export const fontOf = (fonts: Fonts, font: FontRole, weight: number, size: number) => { const w = font === "caps" ? 900 : weight; return `${w} ${size}px ${familyOf(fonts, font, w)}`; };
const spaced = (c: Ctx, px: number) => { if ("letterSpacing" in c) c.letterSpacing = `${px}px`; };
/** Measures words with a canvas. */
export const measureWith = (c: Ctx, fonts: Fonts): Measure => (text, font, weight, tracking) => { c.font = fontOf(fonts, font, weight, 100); spaced(c, tracking * 100); return c.measureText(text).width; };

/** The part of a picture that fills a frame, kept around its focus point. */
export function crop(pic: PhotoInfo, w: number, h: number, use: { x?: number; y?: number; zoom?: number } = {}) {
  const s = Math.max(w / pic.w, h / pic.h) * Math.min(3, Math.max(1, use.zoom ?? 1)), sw = w / s, sh = h / s;
  const at = (focus: number, whole: number, part: number) => Math.min(whole - part, Math.max(0, focus * whole - part / 2));
  return { sx: at(use.x ?? 0.5, pic.w, sw), sy: at(use.y ?? 0.42, pic.h, sh), sw, sh };
}

/** A slice of a ring. Each side moves in by half a gap, so the space between two slices is the same all the way along. */
function slice(c: Ctx, { cx, cy, outer, inner, from, to, gap }: Wedge) { const far = Math.asin(gap / 2 / outer), near = Math.asin(gap / 2 / inner); c.beginPath(); c.arc(cx, cy, outer, from + far, to - far); c.arc(cx, cy, inner, to - near, from + near, true); c.closePath(); }
const trace = (c: Ctx, { shape, x, y, w, h, wedge }: Extract<Op, { op: "photo" }>) => { if (wedge) return slice(c, wedge); c.beginPath(); if (shape === "rect" || shape === "print") c.rect(x, y, w, h); else if (shape === "circle") c.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); else if (shape === "arch") c.roundRect(x, y, w, h, [w / 2, w / 2, 0, 0]); else if (shape === "curve") { c.moveTo(x, y + w * 0.085); c.quadraticCurveTo(x + w / 2, y - w * 0.085, x + w, y + w * 0.085); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath(); } else c.roundRect(x, y, w, h, Math.min(shape === "logo" ? 24 : 34, w / 2, h / 2)); };

/** Draw a scene. The canvas should be the format's size times `scale`. */
export function paint(c: Ctx, scene: Scene, fonts: Fonts, pictures: Pictures, scale = 1) {
  const { format: f, palette: p } = scene, { blank } = pictures;
  c.save(); c.setTransform(scale, 0, 0, scale, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; c.textBaseline = "alphabetic"; c.textAlign = "left";
  const cover = (pic: Picture, x: number, y: number, w: number, h: number, use: { x?: number; y?: number; zoom?: number }) => { const k = crop(pic, w, h, use); c.drawImage(pic.source, k.sx, k.sy, k.sw, k.sh, x, y, w, h); };
  const run = (op: Op) => {
    switch (op.op) {
      case "background": {
        const b = backgroundById(op.id);
        c.fillStyle = p.bg; c.fillRect(0, 0, f.w, f.h);
        c.save(); if (b.paint) b.paint(c, f, p, { symbol: op.symbol, below: op.below }); else if (pictures.background) cover(pictures.background, 0, 0, f.w, f.h, { y: b.keep ?? 0.5 }); c.restore();
        if (op.foot && b.id !== "plain") {
          // The picture or drawing sinks into the color behind words near the bottom.
          const dark = isDark(p) ? p.deep : p.bg, from = op.foot - f.h * 0.2, g = c.createLinearGradient(0, from, 0, f.h), hold = (op.foot - f.h * 0.015 - from) / (f.h - from); for (const [t, a] of [[0, 0], [0.35, 0.14], [0.7, 0.44], [1, 0.62]]) g.addColorStop(hold * t, alpha(dark, a)); g.addColorStop(1, alpha(dark, 0.8)); c.fillStyle = g; c.fillRect(0, from, f.w, f.h - from);
        }
        return;
      }
      case "rect": c.beginPath(); c.roundRect(op.x, op.y, op.w, op.h, Math.min(op.r, op.h / 2, op.w / 2)); if (op.fill) { c.fillStyle = op.fill; c.fill(); } if (op.line) { c.strokeStyle = op.line; c.lineWidth = 6; c.stroke(); } return;
      case "text": c.font = fontOf(fonts, op.font, op.weight, op.size); spaced(c, op.tracking * op.size); c.fillStyle = op.color; for (const s of op.segs) c.fillText(s.text, s.x, op.y); spaced(c, 0); return;
      case "qr": {
        const code = QR.create(op.text, { errorCorrectionLevel: "M" }).modules, quiet = 3, cell = op.size / (code.size + quiet * 2);
        c.fillStyle = "#ffffff"; c.beginPath(); c.roundRect(op.x, op.y, op.size, op.size, 14); c.fill(); c.fillStyle = "#111111";
        // One path, so there are no hairlines between squares.
        c.beginPath(); for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) if (code.get(y, x)) c.rect(op.x + (x + quiet) * cell, op.y + (y + quiet) * cell, cell + 0.3, cell + 0.3); c.fill(); return;
      }
      case "photo": {
        const pic = pictures.photos[op.slot], use: { x?: number; y?: number; zoom?: number } = op.use ?? {}; c.save();
        if (!pic) {
          trace(c, op); c.fillStyle = luminance(p.bg) < 0.2 ? "#ffffff33" : "#11111122"; c.fill();
          if (op.empty) { c.font = fontOf(fonts, "display", 600, 34); c.textAlign = "center"; c.fillStyle = p.ink; c.fillText(op.empty, op.x + op.w / 2, op.y + op.h * 0.62); c.textAlign = "left"; }
        } else if (op.shape === "logo") {
          trace(c, op); c.fillStyle = "#ffffff"; c.fill(); const s = Math.min((op.w - 44) / pic.w, (op.h - 44) / pic.h); c.drawImage(pic.source, op.x + (op.w - pic.w * s) / 2, op.y + (op.h - pic.h * s) / 2, pic.w * s, pic.h * s);
        } else {
          if (op.over) {
            // Lined up with the photo it was cut from, so people carry on past the photo's top edge.
            const from = pictures.photos[op.over.slot] ?? pic, k = crop(from, op.w, op.h, use), s = op.w / k.sw, layer = blank?.(Math.ceil(f.w * scale), Math.ceil(f.h * scale)), t = (layer?.getContext("2d") as Ctx | undefined) ?? c; t.save(); if (layer) t.setTransform(scale, 0, 0, scale, 0, 0); t.beginPath(); t.rect(0, op.over.top, f.w, f.h - op.over.top); t.clip(); t.imageSmoothingEnabled = true; t.imageSmoothingQuality = "high";
            t.drawImage(pic.source, op.x - k.sx * s, op.y - k.sy * s, from.w * s, from.h * s); t.restore(); if (layer) { if (op.tone && op.tone !== "color") treat(t, layer.width, layer.height, p, op.tone, scale, blank!); c.drawImage(layer, 0, 0, f.w, f.h); } c.restore(); return;
          }
          let [x, y, w, h] = [op.x, op.y, op.w, op.h], draw = (t: Ctx) => { const k = crop(pic, op.w, op.h, use); t.drawImage(pic.source, k.sx, k.sy, k.sw, k.sh, op.x, op.y, op.w, op.h); };
          if (op.stand) {
            // Zooming in keeps the top of the head where it is and lets the rest run off the bottom.
            const base = Math.min(op.w / pic.w, op.h / pic.h), s = base * Math.min(3, Math.max(1, use.zoom ?? 1)), pw = pic.w * s, ph = pic.h * s, top = op.y + op.h - pic.h * base;
            const spare = op.w - pic.w * base, px = op.x + (op.lean === "left" ? 0 : op.lean === "right" ? spare : spare / 2) - (pw - pic.w * base) * (use.x ?? 0.5); [x, y, w, h] = [px, top, pw, ph]; draw = (t) => t.drawImage(pic.source, px, top, pw, ph);
          } else if (pic.cutout) { c.fillStyle = p.pop; trace(c, op); c.fill(); }
          // Paper under the photo: a white border on a print, and a ragged rim on a torn piece.
          if (op.shape === "print") { const m = Math.min(op.w, op.h) * 0.045; c.save(); lifted(c, scale); c.fillStyle = "#fbf9f4"; c.fillRect(op.x - m, op.y - m, op.w + m * 2, op.h + m * 2); c.restore(); }
          if (op.shape === "torn") { c.save(); lifted(c, scale); c.fillStyle = PAPER; tornPath(c, op.x, op.y, op.w, op.h, op.slot); c.fill(); c.restore(); tornPath(c, op.x, op.y, op.w, op.h, op.slot, 11, 13); c.clip(); }
          else if (op.shape !== "rect") { trace(c, op); c.clip(); }
          // Work only on the part that shows. The extra room is for photos that are tilted.
          const tone = op.tone ?? "color", spare = 90; if (op.rim) [x, y, w, h] = [x - 16, y - 16, w + 32, h + 32]; [x, w] = [Math.max(-spare, x), Math.min(f.w + spare, x + w) - Math.max(-spare, x)]; [y, h] = [Math.max(-spare, y), Math.min(f.h + spare, y + h) - Math.max(-spare, y)];
          if (blank && w > 0 && h > 0 && (tone !== "color" || op.fade || op.rim)) {
            const layer = blank(Math.ceil(w * scale), Math.ceil(h * scale)), t = layer.getContext("2d", { willReadFrequently: true }) as Ctx; t.imageSmoothingEnabled = true; t.imageSmoothingQuality = "high";
            t.setTransform(scale, 0, 0, scale, -x * scale, -y * scale); draw(t); treat(t, layer.width, layer.height, p, tone, scale, blank);
            if (GRAIN[tone]) grain(t, x, y, w, h, GRAIN[tone]!, blank, true);
            if (op.fade) { const g = t.createLinearGradient(0, op.y, 0, op.y + op.fade); for (const [at, a] of [[0, 1], [0.25, 0.86], [0.5, 0.5], [0.75, 0.14], [1, 0]]) g.addColorStop(at, `rgba(0,0,0,${a})`); t.globalCompositeOperation = "destination-out"; t.fillStyle = g; t.fillRect(op.x, op.y, op.w, op.fade); }
            const [lw, lh] = [layer.width / scale, layer.height / scale];
            if (op.rim) {
              const edge = blank(layer.width, layer.height), e = edge.getContext("2d") as Ctx, r = 9 * scale; e.drawImage(layer, 0, 0); e.globalCompositeOperation = "source-in"; e.fillStyle = PAPER; e.fillRect(0, 0, edge.width, edge.height);
              const cut = blank(layer.width, layer.height), k = cut.getContext("2d") as Ctx; for (let i = 0; i < 28; i++) k.drawImage(edge, Math.cos((i / 28) * Math.PI * 2) * r, Math.sin((i / 28) * Math.PI * 2) * r); k.drawImage(edge, 0, 0); c.save(); lifted(c, scale, 22); c.drawImage(cut, x, y, lw, lh); c.restore();
            }
            c.drawImage(layer, x, y, lw, lh);
          } else draw(c);
          if (op.shade) {
            // Shade deep enough that white words are easy to read on even the brightest photo, gone by the middle.
            const dark = op.shade.dark ? "#12100e" : isDark(p) ? p.deep : p.bg, { top, gone, bottom, side } = op.shade, soft = side && blank ? blank(Math.ceil(f.w * scale), Math.ceil(f.h * scale)) : null, page = c; if (soft) { c = soft.getContext("2d") as Ctx; c.setTransform(scale, 0, 0, scale, 0, 0); } const band = (from: number, solid: number, end: number) => { const g = c.createLinearGradient(0, from, 0, end), hold = (solid - from) / (end - from); g.addColorStop(0, alpha(dark, 0.86)); g.addColorStop(hold, alpha(dark, 0.68)); for (const [t, a] of [[0.3, 0.46], [0.6, 0.18], [0.85, 0.04], [1, 0]]) g.addColorStop(hold + (1 - hold) * t, alpha(dark, a)); c.fillStyle = g; c.fillRect(0, Math.min(from, end), f.w, Math.abs(end - from)); };
            if (top > 0) band(0, Math.min(top + 24, gone - 12), gone); if (bottom < f.h) band(f.h, bottom - 24, Math.max(0, bottom - f.h * (op.shade.dark ? 0.3 : 0.22)));
            // Past the end of the words, the shade thins out and the photo shows.
            if (soft && side) { const from = Math.min(f.w, side + 40), g = c.createLinearGradient(from, 0, from + f.w * 0.34, 0); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.7)"); c.globalCompositeOperation = "destination-out"; c.fillStyle = g; c.fillRect(from, 0, f.w, f.h); c = page; c.drawImage(soft as CanvasImageSource, 0, 0, f.w, f.h); }
          }
        }
        c.restore(); return;
      }
      case "group": c.save(); c.translate(op.cx, op.cy); c.rotate(op.turn); c.translate(-op.cx, -op.cy); op.ops.forEach(run); c.restore();
    }
  };
  scene.ops.forEach(run); c.restore();
}
