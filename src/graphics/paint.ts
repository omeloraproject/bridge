import QR from "qrcode";
import { backgroundById, type Ctx } from "./backgrounds.ts";
import { drawDecor, trace } from "./decor.ts";
import { alpha, luminance } from "./palettes.ts";
import type { FontRole, Measure, Op, PhotoInfo, Scene } from "./types.ts";

/** Anything a canvas can draw, with its real size. */
export type Picture = PhotoInfo & { source: CanvasImageSource };
/** The names the fonts were loaded under. */
export type Fonts = Record<FontRole, string>;
export type Pictures = { photos: Record<string, Picture | undefined>; background?: Picture };

export const fontOf = (fonts: Fonts, font: FontRole, weight: number, size: number) => `${font === "serif" ? 400 : weight} ${size}px ${fonts[font]}`;
const spaced = (c: Ctx, px: number) => { if ("letterSpacing" in c) c.letterSpacing = `${px}px`; };
/** Measures words with a canvas. */
export const measureWith = (c: Ctx, fonts: Fonts): Measure => (text, font, weight, tracking) => { c.font = fontOf(fonts, font, weight, 100); spaced(c, tracking * 100); return c.measureText(text).width; };

/** The part of a picture that fills a frame, kept around its focus point. */
export function crop(pic: PhotoInfo, w: number, h: number, use: { x?: number; y?: number; zoom?: number } = {}) {
  const s = Math.max(w / pic.w, h / pic.h) * Math.min(3, Math.max(1, use.zoom ?? 1)), sw = w / s, sh = h / s;
  const at = (focus: number, whole: number, part: number) => Math.min(whole - part, Math.max(0, focus * whole - part / 2));
  return { sx: at(use.x ?? 0.5, pic.w, sw), sy: at(use.y ?? 0.42, pic.h, sh), sw, sh };
}

/** Draw a scene. The canvas should be the format's size times `scale`. */
export function paint(c: Ctx, scene: Scene, fonts: Fonts, pictures: Pictures, scale = 1) {
  const { format: f, palette: p } = scene; let decorated = 0;
  c.save(); c.setTransform(scale, 0, 0, scale, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; c.textBaseline = "alphabetic"; c.textAlign = "left";
  const cover = (pic: Picture, x: number, y: number, w: number, h: number, use: { x?: number; y?: number; zoom?: number }) => { const k = crop(pic, w, h, use); c.drawImage(pic.source, k.sx, k.sy, k.sw, k.sh, x, y, w, h); };
  const run = (op: Op) => {
    switch (op.op) {
      case "background": {
        const b = backgroundById(op.id);
        c.fillStyle = p.bg; c.fillRect(0, 0, f.w, f.h);
        c.save(); if (b.paint) b.paint(c, f, p, { echo: op.echo, family: fonts.display }); else if (pictures.background) cover(pictures.background, 0, 0, f.w, f.h, { y: b.keep ?? 0.5 }); c.restore(); return;
      }
      case "decor": c.save(); c.translate(op.x, op.y); c.rotate(op.turn); c.scale(op.size / 100, op.size / 100); drawDecor(c, op.id, decorated++, op.color, p.bg); c.restore(); return;
      case "rect": c.beginPath(); c.roundRect(op.x, op.y, op.w, op.h, Math.min(op.r, op.h / 2, op.w / 2)); if (op.fill) { c.fillStyle = op.fill; c.fill(); } if (op.line) { c.strokeStyle = op.line; c.lineWidth = 3.5; c.stroke(); } return;
      case "shade": {
        if (op.from === "all") { c.fillStyle = alpha("#0d0d18", op.strength); c.fillRect(0, 0, f.w, f.h); return; }
        // The bottom shade reaches higher, because that's where the words are.
        const top = op.from === "top", reach = f.h * (top ? 0.27 : op.reach ?? 0.66), g = c.createLinearGradient(0, top ? 0 : f.h, 0, top ? reach : f.h - reach), s = top ? Math.min(op.strength, 0.55) : op.strength;
        for (const [at, a] of top ? [[0, 1], [0.35, 0.74], [0.65, 0.3], [0.85, 0.08], [1, 0]] : [[0, 1], [0.5, 0.82], [0.74, 0.56], [0.88, 0.2], [1, 0]]) g.addColorStop(at, alpha("#0d0d18", s * a));
        c.fillStyle = g; c.fillRect(0, top ? 0 : f.h - reach, f.w, reach); return;
      }
      case "shape": trace(c, op.shape, op.x, op.y, op.w, op.h); c.fillStyle = op.fill; c.fill(); return;
      case "ruled": c.save(); c.beginPath(); c.roundRect(op.x, op.y, op.w, op.h, 14); c.clip(); c.fillStyle = op.color; for (let y = op.y + 90; y < op.y + op.h; y += 58) c.fillRect(op.x, y, op.w, 2); c.restore(); return;
      case "tape": c.save(); c.translate(op.x, op.y); c.rotate(op.turn); c.fillStyle = alpha(op.color, 0.86); c.fillRect(-op.w / 2, -27, op.w, 54); c.restore(); return;
      case "marker": c.save(); c.translate(op.x, op.y); c.fillStyle = op.color; c.beginPath(); c.moveTo(op.h * 0.05, op.h * 0.03); c.lineTo(op.w, 0); c.lineTo(op.w - op.h * 0.04, op.h * 0.97); c.lineTo(0, op.h); c.closePath(); c.fill(); c.restore(); return;
      case "underline": c.save(); c.strokeStyle = op.color; c.lineWidth = op.size; c.lineCap = "round"; c.beginPath(); c.moveTo(op.x, op.y + op.size); c.quadraticCurveTo(op.x + op.w * 0.45, op.y - op.size * 0.5, op.x + op.w, op.y + op.size * 0.4); c.stroke(); c.restore(); return;
      case "text": c.font = fontOf(fonts, op.font, op.weight, op.size); spaced(c, op.tracking * op.size); c.fillStyle = op.color; for (const s of op.segs) c.fillText(s.text, s.x, op.y); spaced(c, 0); return;
      case "qr": {
        const code = QR.create(op.text, { errorCorrectionLevel: "M" }).modules, quiet = 3, cell = op.size / (code.size + quiet * 2);
        c.fillStyle = "#ffffff"; c.beginPath(); c.roundRect(op.x, op.y, op.size, op.size, 14); c.fill(); c.fillStyle = "#111111";
        // One path, so there are no hairlines between squares.
        c.beginPath(); for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) if (code.get(y, x)) c.rect(op.x + (x + quiet) * cell, op.y + (y + quiet) * cell, cell + 0.3, cell + 0.3); c.fill(); return;
      }
      case "photo": {
        const pic = pictures.photos[op.slot]; c.save();
        if (op.shape === "logo" && pic) {
          trace(c, "logo", op.x, op.y, op.w, op.h); c.fillStyle = "#ffffff"; c.fill(); const s = Math.min((op.w - 44) / pic.w, (op.h - 44) / pic.h); c.drawImage(pic.source, op.x + (op.w - pic.w * s) / 2, op.y + (op.h - pic.h * s) / 2, pic.w * s, pic.h * s);
        } else if (op.stand && pic) {
          const s = Math.min(op.w / pic.w, op.h / pic.h) * Math.min(1.6, Math.max(1, op.use?.zoom ?? 1)), w = pic.w * s, h = pic.h * s; c.beginPath(); c.rect(op.x, op.y - op.h, op.w, op.h * 2); c.clip(); c.drawImage(pic.source, op.x + (op.w - w) / 2 + ((op.use?.x ?? 0.5) - 0.5) * op.w * 0.5, op.y + op.h - h, w, h);
        } else {
          trace(c, op.shape, op.x, op.y, op.w, op.h); c.clip();
          if (pic) { if (pic.cutout) {
            // Leave air above the head, and let the shoulders run out of the frame.
            c.fillStyle = p.pop; c.fillRect(op.x, op.y, op.w, op.h);
            const s = Math.max((op.h * 0.9) / pic.h, (op.w * 0.72) / pic.w) * Math.min(3, Math.max(1, op.use?.zoom ?? 1)), w = pic.w * s; c.drawImage(pic.source, op.x + (op.w - w) / 2 + (0.5 - (op.use?.x ?? 0.5)) * w, op.y + op.h * 0.1 + (0.42 - (op.use?.y ?? 0.42)) * op.h, w, pic.h * s);
          } else cover(pic, op.x, op.y, op.w, op.h, op.use ?? {}); }
          else {
            c.fillStyle = luminance(p.bg) < 0.2 ? "#ffffff33" : "#0d0d1822"; c.fillRect(op.x, op.y, op.w, op.h);
            if (op.empty) { c.font = fontOf(fonts, "display", 600, 34); c.textAlign = "center"; c.fillStyle = p.ink; c.fillText(op.empty, op.x + op.w / 2, op.y + op.h / 2); c.textAlign = "left"; }
          }
        }
        c.restore(); return;
      }
      case "group": c.save(); c.translate(op.cx, op.cy); c.rotate(op.turn); c.translate(-op.cx, -op.cy); op.ops.forEach(run); c.restore();
    }
  };
  scene.ops.forEach(run); c.restore();
}
