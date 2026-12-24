import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { assetsIn, BACKGROUNDS, compose, contrast, color, FORMATS, LAYOUTS, layoutById, layoutsFor, link, longDate, measureWith, palette, PALETTES, palettesFor, paint, readDesign, settle, startCaption, templateById, TEMPLATES, variations, words, type Design, type Op } from "../src/graphics/index.ts";

const FONTS = { display: "TestSora", text: "TestInter", serif: "TestSerif" };
for (const [pkg, name, weights] of [["sora", FONTS.display, [600, 700, 800]], ["inter", FONTS.text, [400, 500, 600, 700]], ["young-serif", FONTS.serif, [400]]] as const) for (const w of weights) GlobalFonts.registerFromPath(`node_modules/@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`, name);
const measure = measureWith(createCanvas(10, 10).getContext("2d") as unknown as CanvasRenderingContext2D, FONTS), PHOTO = { w: 1600, h: 1200 };
const context = (d: Pick<Design, "photos">) => ({ measure, photos: Object.fromEntries(Object.keys(d.photos).map((id) => [id, PHOTO])), brand: { name: "Omelora" } });
const samples = (id: string) => Object.fromEntries(templateById(id).fields.map((f) => [f.id, f.kind === "url" ? "https://fundraise.example.test/give/riverside-key-club-movie-night-for-a-lab" : f.example]));
const photosOf = (id: string) => Object.fromEntries(templateById(id).photos.map((p) => [p.id, { asset: p.id }]));
/** Every line of text, with groups opened up. */
const flat = (ops: Op[]): Op[] => ops.flatMap((o) => (o.op === "group" ? flat(o.ops) : [o]));
const every = function* (text: (id: string) => Record<string, string>) {
  for (const t of TEMPLATES) for (const format of t.formats) for (const layout of layoutsFor({ template: t.id, format, text: text(t.id), photos: photosOf(t.id) }))
    yield { v: 1, template: t.id, format, layout: layout.id, palette: "midnight", background: layout.backgrounds[0] ?? "plain", decor: "none", text: text(t.id), photos: photosOf(t.id) } satisfies Design as Design;
};

test("words are readable on every palette", () => {
  for (const p of PALETTES) {
    for (const bg of [p.bg, p.bg2]) { assert.ok(contrast(p.ink, bg) >= 4.5, `${p.id} ink on ${bg}`); assert.ok(contrast(color(p, "soft"), bg) >= 4.5, `${p.id} soft on ${bg}`); }
    assert.ok(contrast(p.onAccent, p.accent) >= 4.5, `${p.id} on accent`);
  }
});

test("templates only name things that exist", () => {
  const ids = new Set(BACKGROUNDS.map((b) => b.id));
  for (const l of LAYOUTS) for (const b of l.backgrounds) { assert.ok(ids.has(b), `${l.id}: ${b}`); assert.ok(palettesFor(b).length); }
  for (const t of TEMPLATES) { for (const l of t.layouts) assert.equal(layoutById(l).id, l); for (const f of t.formats) assert.ok(layoutsFor({ template: t.id, format: f, text: samples(t.id), photos: {} }).length); }
});

test("everyday text fits every template, layout and shape", () => { for (const d of every(samples)) assert.deepEqual(compose(d, context(d)).problems, [], `${d.template} ${d.layout} ${d.format}`); });

test("text never runs off the sides, short or long", () => {
  const short = (id: string) => Object.fromEntries(templateById(id).fields.map((f) => [f.id, f.kind ? samples(id)[f.id] : "Hi"]));
  const long = (id: string) => Object.fromEntries(templateById(id).fields.map((f) => [f.id, f.kind ? samples(id)[f.id] : "Students across several neighborhoods are learning together this winter with new laptops and books ".repeat(4).slice(0, f.max)]));
  for (const text of [short, samples, long]) for (const d of every(text)) {
    const scene = compose(d, context(d)); if (scene.problems.length) continue;
    for (const o of flat(scene.ops)) if (o.op === "text") { const left = Math.min(...o.segs.map((s) => s.x)); assert.ok(left >= 0 && left + o.w <= 1081 && o.y <= scene.format.h, `${d.template} ${d.layout} ${d.format}`); }
  }
});

test("stories keep words clear of Instagram's buttons", () => { for (const d of every(samples)) if (d.format === "story") for (const o of flat(compose(d, context(d)).ops)) if (o.op === "text" || o.op === "qr") assert.ok(o.y >= 240 && (o.op === "qr" ? o.y + o.size : o.y) <= 1920 - 270, `${d.template} ${d.layout}`); });

test("too much text says what to shorten instead of spilling", () => {
  const d: Design = { ...variations({ template: "awareness", format: "square", text: {}, photos: {} })[0], layout: "big-type", text: { title: "Extraordinarily ".repeat(30), body: "word ".repeat(400) } };
  assert.match(compose(d, context(d)).problems[0], /Shorten/);
});

test("the same input always draws the same thing", () => {
  const start = { template: "opportunity", format: "portrait" as const, text: samples("opportunity"), photos: photosOf("opportunity") };
  assert.deepEqual(variations(start, { seed: 4 }), variations(start, { seed: 4 })); assert.notDeepEqual(variations(start, { seed: 4 }), variations(start, { seed: 5 }));
  const draw = () => { const d = variations(start, { seed: 4 })[0], c = createCanvas(1080, 1350); paint(c.getContext("2d") as unknown as CanvasRenderingContext2D, compose(d, context(d)), FONTS, { photos: {} }); return c.toBuffer("image/png"); };
  assert.ok(draw().equals(draw()));
});

test("variations differ, and avoid colors already in the feed", () => {
  const list = variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: photosOf("opportunity") }, { count: 8, avoid: ["midnight", "coral"] });
  assert.equal(new Set(list.map((d) => `${d.layout}|${d.palette}|${d.background}`)).size, 8); assert.ok(new Set(list.map((d) => d.layout)).size >= 4);
  assert.ok(!list.slice(0, 6).some((d) => ["midnight", "coral"].includes(d.palette)));
  for (const d of list) if (layoutById(d.layout).backgrounds.length) assert.ok(palettesFor(d.background).some((p) => p.id === d.palette), "color goes with the background");
});

test("changing one choice moves the others to something that goes with it", () => {
  const d = settle({ ...variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: {} })[0], layout: "card", background: "mountains", palette: "coral" });
  assert.equal(d.palette, "sky"); assert.equal(settle({ ...d, layout: "photo-top" }).layout === "photo-top", false, "no photo, so no photo layout");
});

test("saved designs are checked before they're used", () => {
  const d = variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: photosOf("opportunity") })[0];
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(d)))?.text, d.text);
  for (const bad of [null, "x", { ...d, v: 2 }, { ...d, template: "nope" }, { ...d, layout: "welcome" }, { ...d, palette: "red" }, { ...d, background: "https://example.test/x.png" }, { ...d, format: "poster" }]) assert.equal(readDesign(bad), null);
  const odd = readDesign({ ...d, text: { ...d.text, extra: "no" }, photos: { photo: { asset: "../../etc" } }, textSize: 40 })!; assert.equal(odd.text.extra, undefined); assert.deepEqual(odd.photos, {}); assert.equal(odd.textSize, 1.2);
});

test("only photos that show count as used", () => {
  const d = { ...variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: {} })[0], photos: { photo: { asset: "a1" } }, background: "asset:b2:light" };
  assert.deepEqual(assetsIn({ ...d, layout: "photo-top" }), ["a1", "b2"]); assert.deepEqual(assetsIn({ ...d, layout: "big-type" }), ["b2"]); assert.deepEqual(assetsIn({ ...d, layout: "editorial" }), ["a1"]);
});

test("words, links, dates and captions", () => {
  assert.deepEqual(words("Read *one book*, \"now\"").map((w) => [w.t, w.hl]), [["Read", false], ["one", true], ["book,", true], ["“now”", false]]); assert.equal(words("5 * 3").length, 3);
  assert.equal(link("https://www.example.test/give/a-b/").map((w) => w.t).join(""), "example.test/give/a-b");
  assert.equal(longDate("2027-01-23"), "Saturday, January 23"); assert.equal(longDate("2027-02-31"), "");
  assert.equal(startCaption(templateById("delivery"), { title: "The laptops are *here*", where: "Nsukka" }), "The laptops are here");
});

test("exports are big enough", () => { assert.equal(FORMATS.portrait.w * FORMATS.portrait.scale, 2160); assert.equal(Math.round(FORMATS.poster.w * FORMATS.poster.scale), 2550); assert.equal(palette("nope").id, PALETTES[0].id); });

test("the engine doesn't depend on the rest of Bridge", () => {
  for (const f of readdirSync("src/graphics").filter((n) => n.endsWith(".ts"))) for (const [, from] of readFileSync(`src/graphics/${f}`, "utf8").matchAll(/from "([^"]+)"/g)) assert.ok(/^\.\/[\w-]+\.ts$/.test(from) || from === "qrcode", `${f} imports ${from}`);
});
