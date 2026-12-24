import QR from "qrcode";

export type PosterData = { title: string; club: string; color: string; link: string; brand: string; photo: string | null; projectPhoto: string | null; when: string; where: string; price: string; action: string; cause: string };
export const FORMATS = { poster: { label: "Poster", hint: "Letter paper, ready to print", w: 1700, h: 2200 }, feed: { label: "Instagram post", hint: "4:5", w: 1080, h: 1350 }, story: { label: "Story", hint: "9:16", w: 1080, h: 1920 } } as const;
export type Format = keyof typeof FORMATS;
export const STYLES = { photo: "Photo", bold: "Big type" } as const;
export type Style = keyof typeof STYLES;

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

function wrap(c: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []; let line = "";
  for (const word of text.split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (line && c.measureText(next).width > width) { lines.push(line); line = word; } else line = next; }
  return line ? [...lines, line] : lines;
}

/** Draw one graphic. Sizes are shares of the width, so every format uses the same design. */
export async function draw(canvas: HTMLCanvasElement, data: PosterData, format: Format, style: Style) {
  const { w, h } = FORMATS[format], c = canvas.getContext("2d")!;
  canvas.width = w; canvas.height = h;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const font = (size: number, weight = 600) => { c.font = `${weight} ${Math.round(size)}px ${family}`; c.letterSpacing = `${-size * (weight > 500 ? 0.04 : 0.015)}px`; };
  await Promise.all([document.fonts.load(`800 40px ${family}`), document.fonts.load(`600 40px ${family}`), document.fonts.load(`400 40px ${family}`)]);
  const bold = style === "bold", pad = w * 0.07, ink = bold ? "#ffffff" : "#111111", soft = bold ? "rgba(255,255,255,.88)" : "#4a4a47";
  c.fillStyle = bold ? data.color : "#ffffff"; c.fillRect(0, 0, w, h);
  c.textBaseline = "alphabetic";

  // Bottom band first: the QR code is the point of the poster, so it never gets squeezed.
  const safe = format === "story" ? h * 0.1 : pad, qr = w * (format === "poster" ? 0.27 : 0.25), bandTop = h - safe - qr;
  const code = document.createElement("canvas");
  await QR.toCanvas(code, data.link, { width: Math.round(qr), margin: 2, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } });
  c.drawImage(code, w - pad - qr, bandTop, qr, qr);
  const textWidth = w - pad * 3 - qr;
  font(w * 0.05); c.fillStyle = bold ? "#ffffff" : data.color; c.fillText(data.action, pad, bandTop + w * 0.045, textWidth);
  font(w * 0.026, 400); c.fillStyle = soft;
  let y = bandTop + w * 0.092;
  for (const line of wrap(c, data.link.replace(/^https?:\/\//, "").replace(/\//g, "/ ").replace(/-/g, "- "), textWidth)) { c.fillText(line.replace(/([/-]) /g, "$1"), pad, y); y += w * 0.035; }
  c.fillText(`${data.club}, with ${data.brand}`, pad, bandTop + qr - w * 0.006, textWidth);

  // Facts sit just above it.
  const facts = [data.when, data.where, data.price].filter(Boolean);
  font(w * 0.043, 600);
  const factLines = facts.flatMap((f) => wrap(c, f, w - pad * 2)), factStep = w * 0.056, factsTop = bandTop - w * 0.06 - (factLines.length - 1) * factStep;
  c.fillStyle = ink; factLines.forEach((l, i) => c.fillText(l, pad, factsTop + i * factStep));
  font(w * 0.034, 400);
  const cause = wrap(c, data.cause.charAt(0).toUpperCase() + data.cause.slice(1), w - pad * 2), causeStep = w * 0.046;
  const causeTop = factsTop - (factLines.length ? w * 0.07 : 0) - (cause.length - 1) * causeStep;
  c.fillStyle = soft; cause.forEach((l, i) => c.fillText(l, pad, causeTop + i * causeStep));

  // The title takes the room that's left, as big as it fits.
  const top = format === "story" ? h * 0.12 : pad, bottom = causeTop - w * 0.06;
  const photo = bold ? null : await load(data.photo ?? data.projectPhoto ?? "").catch(() => null);
  const room = bold ? bottom - top : w * (format === "story" ? 0.42 : 0.27);
  let size = w * (bold ? 0.25 : 0.115), lines: string[] = [];
  const text = bold ? data.title.toUpperCase() : data.title, weight = bold ? 800 : 600;
  for (; size > w * 0.04; size *= 0.95) { font(size, weight); lines = wrap(c, text, w - pad * 2); if (lines.length * size * 0.98 <= room && lines.every((l) => c.measureText(l).width <= w - pad * 2)) break; }
  c.fillStyle = ink;
  const step = size * 0.98, first = bold ? top + size * 0.78 : bottom - (lines.length - 1) * step;
  lines.forEach((l, i) => c.fillText(l, pad, first + i * step));
  if (!bold) {
    const height = first - size * 0.78 - w * 0.055;
    if (photo) { const s = Math.max(w / photo.width, height / photo.height), pw = w / s, ph = height / s; c.drawImage(photo, (photo.width - pw) / 2, (photo.height - ph) / 2, pw, ph, 0, 0, w, height); }
    else { c.fillStyle = data.color; c.fillRect(0, 0, w, height); }
  }
}

/** A one-page letter PDF holding the poster, so it prints at the right size everywhere. */
export async function toPdf(canvas: HTMLCanvasElement): Promise<Blob> {
  const jpeg = new Uint8Array(await (await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no image"))), "image/jpeg", 0.93))).arrayBuffer());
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
