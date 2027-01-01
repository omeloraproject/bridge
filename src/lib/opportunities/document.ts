import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Work } from "@prisma/client";
import PDFDocument from "pdfkit";
import { BRAND } from "@omelora/sunrise/brand";
import { prisma } from "@/lib/prisma";
import { ids, present, rows, str, titleOf, type Data, type Shown, type ShownSection, type Workflow } from "./schema";
import { licenseOf } from "./status";
import { dataOf, workflowOf } from "./work";

/** Turns finished work into something a school can print. */
export type Made = { bytes: Buffer; type: string; name: string };
type Picture = { type: string; data: Buffer };
type Page = { text: string; picture: Picture | null };
type Content = { title: string; subtitle: string; pages: Page[] | null; sections: ShownSection[]; pictures: Map<string, Picture>; credit: string[] };

export const fileName = (title: string, end: string) => `${title.normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).toLowerCase() || "resource"}-${end}`;

/** Who made it, what it came from and how it can be used. Goes with every copy. */
export function creditLines(w: Workflow, data: Data, credit: string | null): string[] {
  const by = credit || str(data.author) || str(data.translator), license = licenseOf(w.id, data);
  return [
    w.id === "translation" ? `Translated from "${str(data.sourceTitle)}" by ${str(data.sourceCredits)} (${str(data.sourceUrl)}). Translated by ${by || "a volunteer"}.` : by ? `Written by ${by}${w.id === "story" && str(data.illustrator) ? `. Illustrated by ${str(data.illustrator)}` : ""}.` : "",
    ...rows(data.pages).flatMap((p, i) => (str(p.artCredit) ? [`Picture on page ${i + 1}: ${str(p.artCredit)}`] : [])), ...rows(data.diagrams).flatMap((d, i) => (str(d.credit) ? [`Diagram ${i + 1}: ${str(d.credit)}`] : [])),
    str(data.sources) && !/^original\.?$/i.test(str(data.sources).trim()) ? `Sources: ${str(data.sources)}` : "",
    data.share === "yes" ? `Shared under ${license} through ${BRAND.name}.` : "",
  ].filter(Boolean);
}

const fonts = path.join(process.cwd(), "node_modules/@expo-google-fonts/noto-sans");
let loaded: Promise<Buffer[]> | null = null;
const loadFonts = () => (loaded ??= Promise.all(["400Regular/NotoSans_400Regular", "700Bold/NotoSans_700Bold"].map((f) => readFile(path.join(fonts, `${f}.ttf`)))).catch((e) => { loaded = null; throw e; }));

/** Every character someone typed, to check the font can draw it. */
const textOf = (c: Content) => JSON.stringify([c.title, c.subtitle, c.pages?.map((p) => p.text), c.sections, c.credit]);

async function pdf(c: Content): Promise<Buffer | null> {
  const [regular, bold] = await loadFonts(), doc = new PDFDocument({ size: "LETTER", margin: 60, bufferPages: true, info: { Title: c.title, Author: BRAND.name }, font: null, lang: "en" } as unknown as PDFKit.PDFDocumentOptions);
  doc.registerFont("regular", regular as unknown as string); doc.registerFont("bold", bold as unknown as string); doc.font("regular");
  // A letter the font doesn't have would print as an empty box.
  const font = (doc as unknown as { _font: { font: { hasGlyphForCodePoint(n: number): boolean } } })._font.font;
  if ([...new Set(textOf(c))].some((ch) => ch.trim() && !/[\p{Cc}\p{Cf}]/u.test(ch) && !font.hasGlyphForCodePoint(ch.codePointAt(0)!))) return null;
  const chunks: Buffer[] = [], done = new Promise<Buffer>((resolve, reject) => { doc.on("data", (b: Buffer) => chunks.push(b)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
  const width = doc.page.width - 120, bottom = () => doc.page.height - 70, need = (h: number) => { if (doc.y + h > bottom()) doc.addPage(); };
  const put = (text: string, size: number, face: "regular" | "bold" = "regular", color = "#1a1a1a", gap = 6) => { doc.font(face).fontSize(size).fillColor(color); need(size * 1.6); doc.text(text.replace(/\r/g, ""), 60, doc.y, { width, lineGap: size * 0.28 }); doc.y += gap; };
  const picture = (p: Picture, height: number) => { need(height); try { doc.image(p.data, 60, doc.y, { fit: [width, height], align: "center", valign: "center" }); doc.y += height + 12; } catch { put("(This picture couldn't be added. Please use the original file.)", 10, "regular", "#666666"); } };
  const items = (list: Shown[], depth = 0) => {
    for (const i of list) {
      if (i.groups) { if (depth === 0) put(i.label, 13, "bold"); i.groups.forEach((g) => { need(60); put(g.title, 11.5, "bold", "#0060a8", 2); items(g.items, depth + 1); doc.y += 4; }); continue; }
      const pictures = (i.files ?? []).flatMap((id) => c.pictures.get(id) ?? []);
      if (i.files && !pictures.length) continue;
      put(i.label, 10, "bold", "#555555", 1);
      if (i.value) put(i.value, 11.5); else pictures.forEach((p) => picture(p, 260));
    }
  };

  if (c.pages) {
    doc.y = 220; doc.font("bold").fontSize(32).fillColor("#111111").text(c.title, 60, doc.y, { width, align: "center" });
    doc.moveDown(0.6).font("regular").fontSize(14).fillColor("#555555").text(c.subtitle, { width, align: "center" });
    for (const p of c.pages) {
      doc.addPage();
      if (p.picture) { doc.y = 70; picture(p.picture, 380); } else doc.y = 240;
      doc.font("regular").fontSize(p.text.length > 400 ? 14 : 20).fillColor("#111111").text(p.text, 60, doc.y, { width, align: "center", lineGap: 8 });
    }
    doc.addPage();
  } else { put(c.title, 24, "bold", "#111111", 2); if (c.subtitle) put(c.subtitle, 12, "regular", "#555555", 14); }
  for (const s of c.sections) { doc.y += 8; need(80); put(s.title, 16, "bold"); items(s.items); }
  if (c.credit.length) { doc.y += 14; need(60); put("Credits", 11, "bold", "#555555", 2); c.credit.forEach((line) => put(line, 9.5, "regular", "#555555", 2)); }
  const range = doc.bufferedPageRange();
  for (let i = range.start + (c.pages ? 1 : 0); i < range.start + range.count; i++) { doc.switchToPage(i); const margin = doc.page.margins.bottom; doc.page.margins.bottom = 0; doc.font("regular").fontSize(9).fillColor("#777777").text(String(c.pages ? i : i + 1), 60, doc.page.height - 45, { width, align: "center", lineBreak: false }); doc.page.margins.bottom = margin; }
  doc.end();
  return done;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** For writing our PDF font can't draw, such as Arabic or Amharic. The browser has the letters, so it can print or save it. */
function page(c: Content): Buffer {
  const src = (p: Picture) => `<img alt="" src="data:${p.type};base64,${p.data.toString("base64")}">`;
  const items = (list: Shown[]): string => list.map((i) => (i.groups ? `<h3 dir="auto">${esc(i.label)}</h3>${i.groups.map((g) => `<section><h4>${esc(g.title)}</h4>${items(g.items)}</section>`).join("")}` : i.files ? i.files.flatMap((id) => c.pictures.get(id) ?? []).map(src).join("") : `<p class="l">${esc(i.label)}</p><p dir="auto">${esc(i.value ?? "")}</p>`)).join("");
  return Buffer.from(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(c.title)}</title><style>body{font:17px/1.6 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:32px;color:#111}p{white-space:pre-wrap;margin:0 0 12px}.l{font-size:13px;font-weight:600;color:#555;margin:0}img{display:block;max-width:100%;max-height:420px;margin:0 auto 16px}.pg{break-before:page;padding:48px 0;text-align:center;font-size:24px}.tip{background:#eaf5ff;border-radius:12px;padding:12px 16px;font-size:15px}@media print{.tip{display:none}}</style></head><body><p class="tip">To save this as a PDF, open your browser's print menu and choose Save as PDF.</p><h1 dir="auto">${esc(c.title)}</h1><p dir="auto">${esc(c.subtitle)}</p>${(c.pages ?? []).map((p) => `<div class="pg">${p.picture ? src(p.picture) : ""}<p dir="auto">${esc(p.text)}</p></div>`).join("")}${c.sections.map((s) => `<h2>${esc(s.title)}</h2>${items(s.items)}`).join("")}${c.credit.map((l) => `<p class="l" dir="auto">${esc(l)}</p>`).join("")}</body></html>`);
}

/** One version as a printable file, or null if it was uploaded as a PDF and there's nothing to draw. */
export async function makeDocument(w: Workflow, data: Data, credit: string | null, audience: "student" | "teacher", find: (ids: string[]) => Promise<{ id: string; type: string; data: Uint8Array }[]>): Promise<Made> {
  const book = w.id === "story" || w.id === "translation", list = rows(data.pages), wanted = [...list.flatMap((p) => ids(p.art)), ...rows(data.diagrams).flatMap((d) => ids(d.image))];
  const pictures = new Map((wanted.length ? await find(wanted) : []).filter((f) => f.type.startsWith("image/")).map((f) => [f.id, { type: f.type, data: Buffer.from(f.data) }]));
  const content: Content = {
    title: titleOf(w, data), pictures, credit: creditLines(w, data, credit),
    subtitle: [str(data.level), str(data.grade), str(data.subject), str(data.to) || str(data.language), audience === "teacher" ? "Teacher's copy, with answers" : ""].filter(Boolean).join("  |  "),
    pages: book && list.length ? list.map((p) => ({ text: str(p.text) || str(p.target), picture: pictures.get(ids(p.art)[0] ?? "") ?? null })) : null,
    // The title and subject are already at the top.
    sections: book ? [] : present(w, data, audience === "teacher" ? ["student", "teacher"] : ["student"]).map((s) => ({ ...s, items: s.items.filter((i) => !["Lesson title", "Lab title", "Collection title", "Subject", "Grade level", "Grade or age group", "Language", "Difficulty"].includes(i.label)) })).filter((s) => s.items.length),
  };
  const bytes = await pdf(content), end = audience === "teacher" ? "teacher" : "student";
  return bytes ? { bytes, type: "application/pdf", name: fileName(content.title, `${end}.pdf`) } : { bytes: page(content), type: "text/html; charset=utf-8", name: fileName(content.title, `${end}.html`) };
}

export async function documentFor(work: Work, audience: "student" | "teacher", version: number | null): Promise<Made | null> {
  const old = version ? await prisma.workVersion.findUnique({ where: { workId_version: { workId: work.id, version } } }) : null;
  if (version && !old) return null;
  return makeDocument(workflowOf(work), dataOf((old ?? work).data), work.credit, audience, (list) => prisma.workFile.findMany({ where: { workId: work.id, id: { in: list } }, select: { id: true, type: true, data: true } }));
}
