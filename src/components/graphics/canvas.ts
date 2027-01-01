import { backgroundById, compose, FORMATS, measureWith, paint, palette, uploaded, type Design, type Fonts, type Picture, type Scene } from "@/graphics";
import { BRAND } from "@omelora/sunrise/brand";

/* Connects the graphics engine to a browser: fonts, pictures and files. */

let ready: Promise<Fonts> | null = null;
/** The page's own fonts, loaded before anything is measured. */
export function fonts() {
  return (ready ??= (async () => {
    const css = getComputedStyle(document.documentElement), family = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const f: Fonts = { display: family("--font-sora", "Sora, sans-serif"), text: family("--font-inter", "Inter, sans-serif") };
    await Promise.all([...[600, 700, 800].map((w) => document.fonts.load(`${w} 40px ${f.display}`)), ...[400, 500, 600, 700, 900].map((w) => document.fonts.load(`${w} 40px ${f.text}`))]);
    return f;
  })());
}

export type Sources = Record<string, { url: string; cutout?: boolean }>;
const pictures = new Map<string, Promise<Picture>>();
export function picture(url: string, cutout = false): Promise<Picture> {
  let known = pictures.get(url);
  if (!known) {
    known = new Promise<Picture>((done, fail) => { const i = new Image(); i.decoding = "async"; i.onload = () => done({ source: i, w: i.naturalWidth, h: i.naturalHeight, cutout }); i.onerror = () => fail(new Error("A photo didn't load.")); i.src = url; });
    known.catch(() => pictures.delete(url)); pictures.set(url, known);
  }
  return known;
}

const blank = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: w, height: h });
/** Just the background in its colors, for choosing one. */
export async function backgroundOnly(canvas: HTMLCanvasElement, id: string, colors: string, scale: number, old: () => boolean) {
  const f = await fonts(), b = backgroundById(id), background = b.file ? await picture(b.file) : undefined; if (old()) return;
  const format = FORMATS.portrait; canvas.width = Math.round(format.w * scale); canvas.height = Math.round(format.h * scale);
  paint(canvas.getContext("2d")!, { format, palette: palette(colors), ops: [{ op: "background", id, echo: "Hello", symbol: format.h * 0.5, below: format.h * 0.4 }], problems: [] }, f, { photos: {}, blank, background }, scale);
}

/** Draw a design at `scale` times 1080 wide. `sources` says where each asset ID's file is. */
export async function render(design: Design, sources: Sources, scale: number): Promise<{ canvas: HTMLCanvasElement; scene: Scene }> {
  const f = await fonts(), get = (id: string) => (sources[id] ? picture(sources[id].url, sources[id].cutout) : Promise.resolve(undefined));
  const photos = Object.fromEntries(await Promise.all(Object.entries(design.photos).map(async ([slot, use]) => [slot, await get(use.asset)] as const)));
  const asset = uploaded(design.background), file = backgroundById(design.background).file, background = asset ? await get(asset) : file ? await picture(file) : undefined;
  const canvas = document.createElement("canvas"), format = FORMATS[design.format], c = canvas.getContext("2d")!;
  const known = Object.fromEntries(Object.entries(photos).flatMap(([slot, p]) => (p ? [[slot, { w: p.w, h: p.h, cutout: p.cutout }]] : [])));
  // Measure before the canvas gets its size, which resets it.
  const scene = compose(design, { measure: measureWith(c, f), photos: known, brand: { name: BRAND.name } });
  canvas.width = Math.round(format.w * scale); canvas.height = Math.round(format.h * scale);
  paint(c, scene, f, { photos, background, blank }, scale);
  return { canvas, scene };
}

const blobOf = (canvas: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no image"))), type, quality));
/** A large PNG for keeping, JPG at the size Instagram uses, PDF for printing. */
export type FileKind = "png" | "jpg" | "pdf";
export async function file(design: Design, sources: Sources, kind: FileKind): Promise<Blob> {
  const { canvas } = await render(design, sources, kind === "jpg" ? FORMATS[design.format].post ?? 1 : FORMATS[design.format].scale);
  return kind === "png" ? blobOf(canvas, "image/png") : kind === "jpg" ? blobOf(canvas, "image/jpeg", 0.93) : toPdf(canvas);
}
/** The largest version that fits in one upload to Bridge: a PNG if it can be, else a JPG of the same size. */
export async function forUpload(design: Design, sources: Sources, limit = 4_000_000) {
  const { canvas } = await render(design, sources, FORMATS[design.format].scale), png = await blobOf(canvas, "image/png"); if (png.size <= limit) return { blob: png, end: "png" };
  for (const q of [0.95, 0.88, 0.75]) { const blob = await blobOf(canvas, "image/jpeg", q); if (blob.size <= limit) return { blob, end: "jpg" }; }
  throw new Error("That file is too big to send. Download it instead.");
}
export async function preview(design: Design, sources: Sources) { const { canvas } = await render(design, sources, 0.6); return canvas.toDataURL("image/jpeg", 0.86); }
export function download(blob: Blob, name: string) { const url = URL.createObjectURL(blob), a = Object.assign(document.createElement("a"), { href: url, download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); }

/** A one-page letter PDF holding the poster, so it prints at the right size everywhere. */
async function toPdf(canvas: HTMLCanvasElement): Promise<Blob> {
  const jpeg = new Uint8Array(await (await blobOf(canvas, "image/jpeg", 0.93)).arrayBuffer());
  const enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []; let size = 0;
  const add = (p: string | Uint8Array) => { const b = typeof p === "string" ? enc.encode(p) : p; parts.push(b); size += b.length; };
  const obj = (n: number, body: string, stream?: Uint8Array) => { at[n] = size; add(`${n} 0 obj\n${body}\n`); if (stream) { add("stream\n"); add(stream); add("\nendstream\n"); } add("endobj\n"); };
  const page = enc.encode("q 612 0 0 792 0 0 cm /P Do Q");
  add("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>"); obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /P 5 0 R >> >> /Contents 4 0 R >>");
  obj(4, `<< /Length ${page.length} >>`, page);
  obj(5, `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  const xref = size;
  add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(at[n]).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}
