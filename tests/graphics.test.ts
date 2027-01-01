import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { openDesign, showPhoto, toneOf, backgroundsFor, FEED_MIX, MOODS, PHOTO_BACKGROUNDS, photoBackground, photoBackgroundsFor, anyBackground, crop, TONES, SUGGESTED, backgroundById, assetsIn, pixels, BACKGROUNDS, HEADLINE_ENDS, piecesIn, CARDS, EASY, compose, contrast, color, FORMATS, LAYOUTS, layoutById, layoutsFor, link, longDate, measureWith, palette, PALETTES, palettesFor, paint, paletteId, paletteParts, readDesign, readPalette, recolored, SUNRISE, settle, startCaption, templateById, TEMPLATES, variations, words, type Design, type Op } from "../src/graphics/index.ts";

// Each weight gets a name of its own. Under one name, this canvas draws every weight as the heaviest.
const load = (pkg: string, weights: number[]) => Object.fromEntries(weights.map((w) => { const name = `Test-${pkg}-${w}`; GlobalFonts.registerFromPath(`node_modules/@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`, name); return [w, name]; }));
const FONTS = { display: load("sora", [600, 700, 800]), text: load("inter", [400, 500, 600, 700, 900]) };
const measure = measureWith(createCanvas(10, 10).getContext("2d") as unknown as CanvasRenderingContext2D, FONTS), PHOTO = { w: 1600, h: 1200 };
const context = (d: Pick<Design, "photos">) => ({ measure, photos: Object.fromEntries(Object.keys(d.photos).map((id) => [id, PHOTO])), brand: { name: "Omelora" } });
const samples = (id: string) => Object.fromEntries(templateById(id).fields.map((f) => [f.id, f.kind === "url" ? "https://fundraise.example.test/give/riverside-key-club-movie-night-for-a-lab" : f.example]));
const photosOf = (id: string) => Object.fromEntries(templateById(id).photos.map((p) => [p.id, { asset: p.id }]));
/** Every line of text, with groups opened up. */
const flat = (ops: Op[]): Op[] => ops.flatMap((o) => (o.op === "group" ? flat(o.ops) : [o]));
const every = function* (text: (id: string) => Record<string, string>) {
  for (const t of TEMPLATES) for (const format of t.formats) for (const layout of layoutsFor({ template: t.id, format, text: text(t.id), photos: photosOf(t.id) }))
    yield { v: 1, template: t.id, format, layout: layout.id, palette: "navy", background: layout.backgrounds[0] ?? "plain", text: text(t.id), photos: photosOf(t.id) } satisfies Design as Design;
};

test("words are readable on every palette", () => {
  for (const p of PALETTES) {
    // White on a bright color passes for large or bold words only, so those palettes must be marked to draw small words bold.
    const least = p.bold ? EASY : 4.5; for (const bg of [p.bg, p.bg2]) { assert.ok(contrast(p.ink, bg) >= least, `${p.id} ink on ${bg}`); assert.ok(contrast(color(p, "soft"), bg) >= least, `${p.id} soft on ${bg}`); }
    assert.ok(contrast(p.onAccent, p.accent) >= EASY, `${p.id} on accent`);
    for (const { id } of CARDS) { assert.ok(contrast(color(p, `on:${id}`), color(p, `card:${id}`)) >= EASY, `${p.id} ${id}`); assert.notEqual(p.cards[id], p.bg, `${p.id} ${id} shows up`); }
    assert.ok(["#ffffff", "#262626", SUNRISE.find((c) => c.id === p.id)?.tone].includes(p.ink), "words are white, dark gray or the color's own deep shade");
  }
});

test("small words are bold where white sits on a bright color", () => {
  const d = { ...variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: photosOf("opportunity") })[0], layout: "below", background: "plain" };
  const lightest = (palette: string) => Math.min(...flat(compose({ ...d, palette }, context(d)).ops).flatMap((o) => (o.op === "text" && o.font === "text" ? [o.weight] : [])));
  assert.equal(lightest("vivid-orange"), 600); assert.equal(lightest("sun"), 500);
});

test("nothing is drawn behind or under a word except a card", () => {
  const starred = (id: string) => Object.fromEntries(Object.entries(samples(id)).map(([k, v]) => [k, k === "title" ? `Read *one book* today` : v]));
  for (const d of every(starred)) for (const o of flat(compose(d, context(d)).ops)) if (o.op === "text") for (const g of o.segs) assert.ok(!g.text.includes("*"), `${d.template} ${d.layout}`);
  assert.ok(!/marker|underline/.test(readFileSync("src/graphics/paint.ts", "utf8")));
});

test("cards and the call to action are styled on their own", () => {
  const swatchHex = SUNRISE.find((c) => c.id === "danger")!.hex, base: Design = { v: 1, template: "event", format: "portrait", layout: "speaker", palette: "sky", background: "plain", text: samples("event"), photos: photosOf("event"), cards: { when: "vivid-orange", name: "danger", role: "navy" } };
  const fills = (d: Design) => { const s = compose(d, context(d)); assert.deepEqual(s.problems, []); return flat(s.ops).flatMap((o) => (o.op === "rect" && o.fill ? [o.fill] : [])); };
  const whole = fills(base), cta = palette("sky").accent; assert.ok(["#fb6400", swatchHex, "#10245a", cta].every((c) => whole.includes(c)));
  for (const style of ["outline", "words"] as const) for (const [part, hex] of [["when", "#fb6400"], ["name", swatchHex], ["role", "#10245a"], ["cta", cta]] as const) assert.deepEqual(fills({ ...base, styles: { [part]: style } }).sort(), whole.filter((c) => c !== hex).sort(), `${part} ${style}`);
  assert.deepEqual(readDesign({ ...base, styles: { cta: "outline", name: "neon", other: "words" } })?.styles, { cta: "outline" });
});

test("automatic looks keep to simple backgrounds", () => {
  for (const t of TEMPLATES) for (let seed = 1; seed < 6; seed++) { const list = variations({ template: t.id, format: t.formats[0], text: samples(t.id), photos: photosOf(t.id) }, { seed }); for (const d of list) { assert.ok(BACKGROUNDS.find((b) => b.id === d.background)?.simple, d.background); } }
});

test("headlines stay in the top part of every graphic", () => {
  // A caption on a photo goes at the bottom instead.
  for (const d of every(samples)) {
    if (layoutById(d.layout).caption) continue; const s = compose(d, context(d)), title = flat(s.ops).flatMap((o) => (o.op === "text" && o.font !== "text" ? [o] : [])).sort((a, b) => b.size - a.size)[0]; if (!title) continue;
    const last = Math.max(...flat(s.ops).flatMap((o) => (o.op === "text" && o.size === title.size && o.font === title.font ? [o.y] : [])));
    assert.ok(last <= s.format.h * HEADLINE_ENDS[d.format], `${d.template} ${d.layout} ${d.format} ends at ${(last / s.format.h).toFixed(2)}`);
  }
});

test("every webinar has the same parts in the same places", () => {
  const spots = (palette: string, background: string, tone?: Design["tone"]) => { const d: Design = { v: 1, template: "event", format: "portrait", layout: "speaker", palette, background, tone, text: samples("event"), photos: photosOf("event") }, s = compose(d, context(d)); assert.deepEqual(s.problems, []); return flat(s.ops).flatMap((o) => (o.op === "text" ? [{ text: o.segs.map((x) => x.text).join(" "), x: Math.min(...o.segs.map((x) => x.x)), y: o.y }] : [])); };
  const one = spots("sky", "simple-sun"), order = [/^UPCOMING/, /^VIRTUAL/, /^PAYING/, /^Bring/, /^SATURDAY/, /^CLAIRE/, /^Senior/, /^LINK IN BIO/].map((r) => { const t = one.find((x) => r.test(x.text)); assert.ok(t, String(r)); return t; });
  for (let i = 1; i < order.length; i++) assert.ok(order[i].y > order[i - 1].y, order[i].text); for (const c of order.slice(4)) assert.ok(c.x > 540, `${c.text} is on the right`);
  for (const [p, b, t] of [["navy", "plain", "mono"], ["sky", "simple-city", "duo"]] as const) assert.deepEqual(spots(p, b, t), one);
  assert.deepEqual(templateById("event").layouts, ["speaker"]);
});

test("automatic looks are half bright, a quarter light, and only a little dark", () => {
  const mood = (id: string) => (Object.keys(MOODS) as (keyof typeof MOODS)[]).find((m) => (MOODS[m] as readonly string[]).includes(id)); assert.ok(SUGGESTED.every((p) => contrast(p.ink, p.bg) >= 3.2 && mood(p.id)));
  for (const seed of [1, 2, 3]) { const seen = variations({ template: "delivery", format: "portrait", text: samples("delivery"), photos: photosOf("delivery") }, { count: 8, seed }).map((d) => mood(d.palette)); for (const m of ["bright", "light", "medium", "dark"] as const) assert.equal(seen.filter((x) => x === m).length, FEED_MIX.filter((x) => x === m).length, `${seed} ${m}`); }
  for (const t of TEMPLATES) for (const d of variations({ template: t.id, format: t.formats[0], text: samples(t.id), photos: photosOf(t.id) }, { count: 8 })) assert.ok(SUGGESTED.some((c) => c.id === d.palette), `${t.id} ${d.palette}`);
});

test("words only go over a photo that has shade behind them", () => {
  for (const d of every(samples)) {
    if (d.layout === "speaker") continue; const s = compose(d, context(d)), ops = flat(s.ops), photos = ops.flatMap((o) => (o.op === "photo" && !o.shade ? [o] : []));
    for (const o of ops) if (o.op === "text" && o.color === s.palette.ink) for (const p of photos) assert.ok(ops.some((r) => r.op === "rect" && r.fill && o.segs[0].x >= r.x && o.segs[0].x + o.w <= r.x + r.w && o.y - o.size * 0.75 >= r.y && o.y <= r.y + r.h) || o.segs[0].x >= p.x + p.w - 4 || o.segs[0].x + o.w <= p.x + 4 || o.y <= p.y + 4 || o.y - o.size * 0.75 >= p.y + p.h - 4, `${d.template} ${d.layout} ${d.format}: ${o.segs[0].text}`);
  }
});

/** The weakest contrast behind any word, one letter at a time, measured from the finished picture. */
function weakest(d: Design, photo?: { w: number; h: number; hex: string }) {
  const s = 0.2, pic = photo && { w: photo.w, h: photo.h, source: createCanvas(photo.w / 4, photo.h / 4) }; if (pic) { const c = pic.source.getContext("2d"); c.fillStyle = photo!.hex; c.fillRect(0, 0, photo!.w, photo!.h); }
  const scene = compose(d, { ...context(d), photos: pic ? { photo: pic } : {} }), { w, h } = scene.format, canvas = createCanvas(Math.round(w * s), Math.round(h * s)), c = canvas.getContext("2d");
  const pictures = { photos: pic ? { photo: { ...pic, w: photo!.w / 4, h: photo!.h / 4 } } : {}, blank: createCanvas } as unknown as Parameters<typeof paint>[3];
  paint(c as unknown as CanvasRenderingContext2D, { ...scene, ops: scene.ops.filter((o) => o.op !== "text") }, FONTS, pictures, s);
  let low = { is: 99, word: "" };
  for (const o of flat(scene.ops)) if (o.op === "text" && o.color === scene.palette.ink) {
    const x = Math.max(0, Math.floor(o.segs[0].x * s)), y = Math.max(0, Math.floor((o.y - o.size * 0.75) * s)), wide = Math.max(1, Math.min(canvas.width - x, Math.ceil(o.w * s))), tall = Math.max(1, Math.ceil(o.size * 0.8 * s)), px = c.getImageData(x, y, wide, tall).data, step = Math.max(2, Math.round(o.size * 0.6 * s));
    for (let a = 0; a < wide; a += step) { const sum = [0, 0, 0]; let n = 0; for (let j = 0; j < tall; j++) for (let i = a; i < Math.min(wide, a + step); i++, n++) for (const k of [0, 1, 2]) sum[k] += px[(j * wide + i) * 4 + k]; const is = contrast(scene.palette.ink, `#${sum.map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("")}`); if (is < low.is) low = { is, word: o.segs[0].text }; }
  }
  return low;
}

test("white words are easy to read on every background we offer", () => {
  for (const l of LAYOUTS) { const t = TEMPLATES.find((t) => t.layouts.includes(l.id))!; if (!t.formats.includes("portrait")) continue;
    for (const [i, background] of l.backgrounds.entries()) { const b = backgroundById(background); if (b.retired || b.file) continue;
      // The lightest colors are the hardest, so they're always checked. The rest take turns.
      for (const p of b.simple ? ["azure", "sage", "lavender", SUGGESTED[i % SUGGESTED.length].id, SUGGESTED[(i * 5 + 3) % SUGGESTED.length].id] : ["azure"]) { const low = weakest({ v: 1, template: t.id, format: "portrait", layout: l.id, palette: p, background, text: samples(t.id), photos: {} }); assert.ok(low.is >= 2.9, `${l.id} ${background} ${p}: "${low.word}" is ${low.is.toFixed(2)}`); }
    }
  }
});

test("white words are easy to read over a full photo, even a white one", () => {
  for (const l of LAYOUTS.filter((l) => !l.backgrounds.length)) for (const [i, tone] of TONES.entries()) { const t = TEMPLATES.find((t) => t.layouts.includes(l.id))!; for (const p of ["azure", "blush", SUGGESTED[i].id]) { const low = weakest({ v: 1, template: t.id, format: "portrait", layout: l.id, palette: p, background: "plain", tone: tone.id, text: samples(t.id), photos: { photo: { asset: "a" } } }, { w: 1600, h: 1200, hex: "#ffffff" }); assert.ok(low.is >= 2.9, `${l.id} ${tone.id} ${p}: "${low.word}" is ${low.is.toFixed(2)}`); } }
});

test("the part of a full photo that matters stays clear of the words", () => {
  for (const l of LAYOUTS.filter((l) => !l.backgrounds.length && !l.caption)) for (const t of TEMPLATES.filter((t) => t.layouts.includes(l.id))) for (const format of t.formats) for (const [w, h] of [[1600, 1200], [1200, 1600]]) for (const y of [0.25, 0.4]) {
    const pic = { w, h }, d: Design = { v: 1, template: t.id, format, layout: l.id, palette: "navy", background: "plain", text: samples(t.id), photos: { photo: { asset: "a", y } } }, s = compose(d, { ...context(d), photos: { photo: pic } }), ops = flat(s.ops), o = ops.find((o) => o.op === "photo"); assert.ok(o?.op === "photo" && o.shade);
    const cut = crop(pic, o.w, o.h, o.use ?? {}), at = o.y + ((y * h - cut.sy) / cut.sh) * o.h; assert.ok(Math.abs(o.y + o.h - s.format.h) < 1 && at > o.shade.top, `${l.id} ${t.id} ${format} ${w}x${h}: ${Math.round(at)} is under words that end at ${Math.round(o.shade.top)}`);
  }
});

test("no short line is left in the middle of a headline", () => {
  const d: Design = { v: 1, template: "project-launch", format: "portrait", layout: "below", palette: "soft-blue", background: "plain", text: { title: "Fundraise with your club" }, photos: { photo: { asset: "a" } } };
  assert.deepEqual(flat(compose(d, context(d)).ops).flatMap((o) => (o.op === "text" && o.font === "caps" ? [o.segs.map((x) => x.text).join(" ")] : [])), ["FUNDRAISE", "WITH YOUR CLUB"]);
});

test("headlines in capitals are white, or a deep shade on pale colors, and take three lines at most", () => {
  for (const t of TEMPLATES) for (const f of t.formats) for (const d of variations({ template: t.id, format: f, text: samples(t.id), photos: photosOf(t.id) }, { count: 8 })) {
    const heads = flat(compose(d, context(d)).ops).flatMap((o) => (o.op === "text" && o.font === "caps" && o.size > 60 ? [o] : [])); assert.ok(heads.length <= 3, `${t.id} ${d.layout} ${f} has ${heads.length} lines`); for (const h of heads) assert.equal(h.color, SUNRISE.find((c) => c.id === d.palette)!.tone ?? "#ffffff", `${t.id} ${d.palette}`);
  }
});

test("a big photo fills the lower half, edge to edge, and its top fades out below the words", () => {
  for (const format of ["portrait", "square", "story"] as const) for (const layout of ["below", "crowd", "welcome", "number", "quote"]) for (const t of TEMPLATES) {
    if (!t.layouts.includes(layout) || !t.formats.includes(format)) continue;
    const d: Design = { v: 1, template: t.id, format, layout, palette: "soft-blue", background: "plain", text: samples(t.id), photos: { photo: { asset: "a" } } }, s = compose(d, { ...context(d), photos: { photo: { w: 1600, h: 1100 } } }), ops = flat(s.ops), photo = ops.find((o) => o.op === "photo"), at = `${t.id} ${layout} ${format}`;
    if (!photo) continue; assert.ok(photo.op === "photo" && photo.fade && photo.x === 0 && photo.w === s.format.w && Math.abs(photo.y + photo.h - s.format.h) < 1 && photo.y >= s.format.h * 0.35, at);
    if (!s.problems.length) for (const o of ops) if (o.op === "text") assert.ok(o.y <= photo.y + 4, `${at} ${o.segs[0].text}`);
  }
});

test("only simple drawings are offered, and older picture backgrounds still open", () => {
  for (const l of LAYOUTS) for (const b of backgroundsFor(l)) assert.ok(b.simple && !b.retired && b.paint, `${l.id} ${b.id}`);
  for (const b of BACKGROUNDS.filter((b) => b.file)) { const d: Design = { v: 1, template: "awareness", format: "portrait", layout: "statement", palette: b.home?.[0] ?? "sky/text", background: b.id, text: samples("awareness"), photos: {} }; assert.ok(b.retired, b.id); assert.deepEqual(openDesign(d), { design: readDesign(d), redrawn: false }); assert.equal(settle(d).background, b.id); }
});

test("posts made with a drawing we took away open with the closest simple one", () => {
  const gone = "mesh sweep halo light echo copier sheets cutouts blocks bars contour halftone arcs strokes tiles petals blooms ripples terrain checks warp grid rays repeat sideways dawn folds leak motion horizon swell ridges rooftops skyline river riso strata offset stairs overlap lenses fade grain sunny clouds moon waves globe heart blossom rainbow savanna sprout leaves squiggle strip simple-flower".split(" ");
  for (const background of gone) {
    const saved = { v: 1, template: "awareness", format: "portrait", layout: "statement", palette: "matte-sky", background, text: samples("awareness"), photos: {} }, { design, redrawn } = openDesign(saved);
    assert.equal(readDesign(saved), null, background); assert.ok(design && redrawn && backgroundById(design.background).simple, background); assert.deepEqual([design.layout, design.palette, design.text], [saved.layout, saved.palette, saved.text]);
  }
  for (const [old, now] of [["horizon", "simple-sun"], ["swell", "simple-wave"], ["terrain", "simple-hills"], ["ridges", "simple-peaks"], ["rooftops", "simple-houses"], ["skyline", "simple-city"], ["river", "simple-river"], ["petals", "plain"], ["simple-flower", "plain"], ["mesh", "plain"]]) assert.equal(openDesign({ v: 1, template: "awareness", format: "portrait", layout: "statement", palette: "matte-sky", background: old, text: samples("awareness"), photos: {} }).design?.background, now);
  // A photo covers this one, so it looks the same as before and doesn't need another check.
  const covered = openDesign({ v: 1, template: "delivery", format: "portrait", layout: "caption", palette: "matte-sky", background: "mesh", text: samples("delivery"), photos: photosOf("delivery") }); assert.ok(covered.design && !covered.redrawn);
});

test("photos around a sun fill their slices, keep the first one in the middle, and stay below the words", () => {
  for (const t of TEMPLATES.filter((t) => t.layouts.includes("sun"))) for (const format of t.formats) for (const count of [3, 4, 5]) {
    const photos = Object.fromEntries(Object.entries(photosOf(t.id)).slice(0, count)), d: Design = { v: 1, template: t.id, format, layout: "sun", palette: "new-year-plum", background: "plain", text: samples(t.id), photos }, s = compose(d, context(d)), ops = flat(s.ops), at = `${t.id} ${format} ${count}`;
    assert.deepEqual(s.problems, [], at); const slices = ops.flatMap((o) => (o.op === "photo" ? [o] : [])), last = Math.max(...ops.flatMap((o) => (o.op === "text" ? [o.y] : []))); assert.equal(slices.length, count, at);
    for (const o of slices) { const g = o.wedge!; assert.ok(g.cy - g.outer > last && o.x >= 0 && o.x + o.w <= s.format.w + 0.01 && o.y + o.h <= s.format.h + 0.01, at);
      // Every point of the slice that's on the graphic has photo behind it.
      for (let i = 0; i <= 20; i++) for (const r of [g.inner, g.outer]) { const a = g.from + ((g.to - g.from) * i) / 20, x = g.cx + Math.cos(a) * r, y = g.cy + Math.sin(a) * r; if (x >= 0 && x <= s.format.w && y <= s.format.h) assert.ok(x >= o.x - 0.5 && x <= o.x + o.w + 0.5 && y >= o.y - 0.5 && y <= o.y + o.h + 0.5, at); } }
    if (count % 2) { const g = slices.find((o) => o.slot === "photo")!.wedge!; assert.ok(Math.abs((g.from + g.to) / 2 - Math.PI * 1.5) < 0.001, at); }
    for (const o of ops) if (o.op === "text") assert.ok(Math.abs(o.segs[0].x + o.w / 2 - 540) < 12, at);
  }
  assert.ok(!layoutsFor({ template: "delivery", format: "portrait", text: samples("delivery"), photos: { photo: { asset: "a" }, photo2: { asset: "b" } } }).some((l) => l.id === "sun"), "two photos aren't enough");
});

test("the two colors from our New Year post are saved", () => { assert.equal(palette("new-year-plum").bg, "#551d5a"); assert.equal(palette("berry").bg, "#7b2b47"); });

test("a wrap-up shows the whole picture of the call", () => {
  const d: Design = { v: 1, template: "event-recap", format: "portrait", layout: "recap", palette: "soft-blue", background: "simple-hills", text: samples("event-recap"), photos: { photo: { asset: "a" } } };
  for (const [w, h] of [[2550, 1624], [900, 1600]]) { const photo = flat(compose(d, { ...context(d), photos: { photo: { w, h } } }).ops).find((o) => o.op === "photo"); assert.ok(photo?.op === "photo" && Math.abs(photo.w / photo.h - w / h) < 0.01); assert.ok(Math.abs(photo.x + photo.w / 2 - 540) < 1); }
});

test("volunteer opportunities are centered", () => {
  const start = { template: "opportunity", format: "portrait" as const, text: samples("opportunity"), photos: photosOf("opportunity") };
  for (const layout of ["crowd", "below", "statement"]) { const d: Design = { v: 1, ...start, layout, palette: "soft-green", background: "plain" }; for (const o of flat(compose(d, context(d)).ops)) if (o.op === "text") assert.ok(Math.abs((o.segs[0].x + o.segs[0].x + o.w) / 2 - 540) < 12, `${layout} ${o.segs[0].text}`); }
});

test("the same photo never shows twice in one graphic", () => {
  const d: Design = { v: 1, template: "delivery", format: "portrait", layout: "photo-row", palette: "white", background: "plain", text: samples("delivery"), photos: { photo: { asset: "a1" }, photo2: { asset: "a1" } } };
  assert.match(compose(d, context(d)).problems.join(" "), /already in this graphic/); assert.ok(!layoutsFor(d).some((l) => l.id === "photo-row"));
});

test("automatic cards aren't orange, pink or purple by default", () => {
  const loud = ["orange", "vivid-orange", "pink", "vivid-pink", "purple", "vivid-purple"], count = PALETTES.filter((p) => (["when", "name", "role"] as const).filter((id) => loud.includes(SUNRISE.find((c) => c.hex === color(p, `card:${id}`))?.id ?? "")).length > 1);
  assert.deepEqual(count.map((p) => p.id), []);
});

test("photo colors are checked and never change the words", () => {
  const d: Design = { v: 1, template: "opportunity", format: "portrait", layout: "crowd", palette: "sky", background: "simple-wave", text: samples("opportunity"), photos: photosOf("opportunity") }, words = (x: Design) => flat(compose(x, context(x)).ops).filter((o) => o.op === "text");
  for (const { id } of TONES) { assert.deepEqual(words({ ...d, tone: id }), words(d)); assert.equal(readDesign({ ...d, tone: id })?.tone, id); } assert.equal(readDesign({ ...d, tone: "sepia" })?.tone, undefined);
});

test("a background only goes quiet when there are words near the bottom", () => {
  const foot = (template: string, layout: string) => { const d: Design = { v: 1, template, format: "portrait", layout, palette: "lavender", background: "simple-hills", text: { ...samples(template), org: "" }, photos: {} }, o = compose(d, context(d)).ops[0]; assert.ok(o.op === "background"); return o.foot; };
  assert.equal(foot("milestone", "number"), undefined); assert.ok(foot("awareness", "open")! > 1370 * 0.55);
});

test("words can go on the left or in the middle", () => {
  const d: Design = { v: 1, template: "awareness", format: "portrait", layout: "statement", palette: "navy", background: "plain", text: samples("awareness"), photos: {} }, starts = (x: Design) => flat(compose(x, context(x)).ops).flatMap((o) => (o.op === "text" ? [Math.round(o.segs[0].x)] : [])), middles = (x: Design) => flat(compose(x, context(x)).ops).flatMap((o) => (o.op === "text" ? [o.segs[0].x + o.w / 2] : []));
  assert.equal(new Set(starts(d)).size, 1); assert.ok(middles({ ...d, align: "center" }).every((x) => Math.abs(x - 540) < 12));
  assert.equal(readDesign({ ...d, align: "center" })?.align, "center"); assert.equal(readDesign({ ...d, align: "right" })?.align, undefined);
});

test("each card can have its own Sunrise color", () => {
  const d: Design = { v: 1, template: "event", format: "portrait", layout: "speaker", palette: "sky", background: "plain", text: samples("event"), photos: photosOf("event"), cards: { when: "vivid-orange", name: "sun" } }, s = compose(d, context(d));
  const fills = flat(s.ops).flatMap((o) => (o.op === "rect" && o.fill ? [o.fill] : [])); assert.ok(fills.includes("#fb6400") && fills.includes("#ffc800"));
  assert.ok(flat(s.ops).some((o) => o.op === "text" && o.color === "#262626" && /CLAIRE/.test(o.segs[0].text)), "words on a yellow card are dark");
  assert.deepEqual(piecesIn(layoutById("speaker"), "portrait", samples("event")), ["when", "name", "role", "cta"]);
  assert.deepEqual(readDesign({ ...d, cards: { when: "vivid-orange", name: "#ff0000", other: "sun" } })?.cards, { when: "vivid-orange" });
});

test("graphics use only Sora and Inter, and capitals are always heavy", () => {
  for (const heading of [undefined, "display", "caps"] as const) for (const l of LAYOUTS) for (const t of TEMPLATES.filter((t) => t.layouts.includes(l.id))) {
    const d: Design = { v: 1, template: t.id, format: t.formats.find((f) => !l.formats || l.formats.includes(f)) ?? t.formats[0], layout: l.id, palette: "blue", background: l.backgrounds[0] ?? "plain", text: samples(t.id), photos: photosOf(t.id), heading }, s = compose(d, context(d));
    assert.deepEqual(s.problems, [], `${l.id} ${t.id} ${heading}`);
    for (const o of flat(s.ops)) if (o.op === "text") { assert.ok(["display", "caps", "text"].includes(o.font)); if (o.font === "caps") { assert.equal(o.weight, 900); for (const x of o.segs) assert.equal(x.text, x.text.toUpperCase()); } }
  }
  const d = { ...variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: {} })[0], heading: "caps" as const };
  assert.equal(readDesign(d)?.heading, "caps"); assert.equal(readDesign({ ...d, heading: "comic" })?.heading, undefined);
});

test("the colors are Sunrise's own", () => {
  const css = readFileSync("node_modules/@omelora/sunrise/sunrise.css", "utf8"), real = new Map([...css.matchAll(/--sr-([a-z-]+): *(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
  // The soft colors are ours. Each names the Sunrise color it comes from, and carries a white headline.
  for (const c of SUNRISE) if (c.from) { assert.ok(real.has(c.from), c.id); assert.ok(contrast(palette(c.id).ink, c.hex) >= (c.tone ? 4.5 : EASY), c.id); } else assert.equal(c.hex, real.get(c.id), c.id);
  for (const id of ["red", "orange", "sun", "lime", "sky", "blue", "navy", "purple", "pink", "ink", "text", "muted", "surface", "cream", "white"]) assert.ok(SUNRISE.some((c) => c.id === id), id);
});

test("colors can be mixed, but only from Sunrise", () => {
  assert.equal(readPalette("sky/white/sun")?.ink, "#ffffff"); assert.equal(readPalette("sky/white/sun")?.accent, "#ffc800");
  for (const bad of ["mauve", "sky/red", "sky/white/mauve", "sky/white/sun/x", "", "#ff0000"]) assert.equal(readPalette(bad), null, bad);
  assert.equal(paletteId({ bg: "sky" }), "sky"); assert.deepEqual(paletteParts("navy"), { bg: "navy", ink: "white", accent: "sun" });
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
  const d: Design = { ...variations({ template: "awareness", format: "square", text: {}, photos: {} })[0], layout: "statement", text: { title: "Extraordinarily ".repeat(30), body: "word ".repeat(400) } };
  assert.match(compose(d, context(d)).problems[0], /Shorten/);
});

test("the same input always draws the same thing", () => {
  const start = { template: "opportunity", format: "portrait" as const, text: samples("opportunity"), photos: photosOf("opportunity") };
  assert.deepEqual(variations(start, { seed: 4 }), variations(start, { seed: 4 })); assert.notDeepEqual(variations(start, { seed: 4 }), variations(start, { seed: 5 }));
  const draw = () => { const d = variations(start, { seed: 4 })[0], c = createCanvas(1080, 1350); paint(c.getContext("2d") as unknown as CanvasRenderingContext2D, compose(d, context(d)), FONTS, { photos: {} }); return c.toBuffer("image/png"); };
  assert.ok(draw().equals(draw()));
});

test("looks differ in shape, background and color, keep photos in their own color, and avoid what's already in the feed", () => {
  const start = { template: "delivery", format: "portrait" as const, text: samples("delivery"), photos: photosOf("delivery") };
  for (const seed of [1, 2, 3, 4]) {
    const list = variations(start, { count: 8, seed }), kinds = (of: (d: Design) => string | undefined) => new Set(list.map(of).filter(Boolean)).size;
    assert.ok(kinds((d) => d.layout) >= 6 && kinds((d) => d.palette) === 8 && kinds((d) => d.background) >= 3 && list.every((d) => layoutById(d.layout).simple && backgroundById(d.background).simple && (!d.tone || d.tone === "color")), JSON.stringify(list.map((d) => [d.layout, d.palette, d.background, d.tone])));
    for (const d of list) if (layoutById(d.layout).backgrounds.length) assert.ok(palettesFor(d.background).some((p) => p.id === d.palette), "color goes with the background");
    // The next post never repeats the one before it.
    const [one] = list, [next] = variations(start, { count: 1, seed, avoid: [one.layout, one.palette, one.background, one.tone!] }); assert.ok(next.layout !== one.layout && next.palette !== one.palette && (next.background !== one.background || next.background === "plain" || !layoutById(next.layout).backgrounds.length));
  }
});

test("changing one choice moves the others to something that goes with it", () => {
  const d = settle({ ...variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: {} })[0], layout: "statement", background: "mountains", palette: "red" });
  assert.equal(d.palette, "red/text/sun"); assert.equal(settle({ ...d, palette: "sky/white" }).palette, "sky/white", "a color someone chose stays"); assert.equal(settle({ ...d, layout: "crowd" }).layout === "crowd", false, "no photo, so no photo layout");
});

test("a chosen color always sticks", () => {
  const start = { template: "opportunity", format: "portrait" as const, text: samples("opportunity"), photos: photosOf("opportunity") };
  for (const seed of [1, 2, 3]) for (const d of variations(start, { count: 24, seed })) for (const to of ["navy", "lime", "cream", "red/white/sun"]) assert.equal(recolored(d, to).palette.split("/")[0], to.split("/")[0], `${d.layout} ${d.background} ${to}`);
  assert.equal(recolored({ ...variations(start)[0], layout: "statement", background: "snowy", palette: "soft-blue" }, "soft-blue//ink").background, "snowy", "a color the background comes in keeps it");
});

test("saved designs are checked before they're used", () => {
  const d = variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: photosOf("opportunity") })[0];
  assert.deepEqual(readDesign(JSON.parse(JSON.stringify(d)))?.text, d.text);
  for (const bad of [null, "x", { ...d, v: 2 }, { ...d, template: "nope" }, { ...d, layout: "welcome" }, { ...d, palette: "mauve" }, { ...d, background: "https://example.test/x.png" }, { ...d, format: "poster" }]) assert.equal(readDesign(bad), null);
  const odd = readDesign({ ...d, text: { ...d.text, extra: "no" }, photos: { photo: { asset: "../../etc" } }, textSize: 40 })!; assert.equal(odd.text.extra, undefined); assert.deepEqual(odd.photos, {}); assert.equal(odd.textSize, 1.2);
});

test("designs made with a layout, color or background we replaced still open", () => {
  const old: [string, string, string, string, string][] = [["opportunity", "big-type", "sunrise", "glow", "statement"], ["awareness", "centered", "grape", "dots", "statement"], ["project-launch", "card", "paper", "hills", "statement"], ["delivery", "photo-top", "marigold", "ruled", "below"], ["club-joins", "side-photo", "sky", "squiggle", "tall"], ["club-photos", "snapshots", "coral", "sunrise", "collage"],
    ["delivery", "editorial", "forest", "plain", "documentary"], ["real-photo", "editorial", "forest", "plain", "clean"], ["volunteer-spotlight", "editorial", "forest", "plain", "quote-full"], ["team-welcome", "spotlight", "lime", "hills", "welcome"], ["event", "event", "midnight", "rays", "speaker"], ["milestone", "number-photo", "blush", "plain", "number-full"], ["partnership", "partners", "sky", "waves", "band"], ["cover", "cover", "midnight", "plain", "documentary"]];
  for (const [template, layout, palette, background, now] of old) {
    const saved = { v: 1, template, format: templateById(template).formats[0], layout, palette, background, decor: "none", text: samples(template), photos: photosOf(template), signOff: false }, { design, redrawn } = openDesign(saved); assert.equal(readDesign(saved), null, "a browser can't send one");
    assert.ok(design && redrawn, `${template} ${layout}`); assert.equal(design.layout, now); assert.deepEqual(readDesign(design), design); assert.deepEqual(design.text, readDesign({ ...design, text: saved.text })!.text); assert.deepEqual(design.photos, readDesign({ ...design, photos: saved.photos })!.photos); assert.deepEqual(compose(design, context(design)).problems, [], `${template} ${layout}`);
  }
  const d = variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: {} })[0]; assert.deepEqual(openDesign(d), { design: readDesign(d), redrawn: false });
  for (const bad of [null, "x", { ...d, template: "nope" }, { ...d, layout: "nope" }, { ...d, palette: "mauve" }, { ...d, background: "nope" }]) assert.deepEqual(openDesign(bad), { design: null, redrawn: false });
});

test("a photo added after picking a look still shows, and the colors stay", () => {
  const d: Design = { v: 1, template: "opportunity", format: "portrait", layout: "statement", palette: "navy", background: "simple-sun", text: samples("opportunity"), photos: {} }, added = { ...d, photos: { photo: { asset: "photo" } } };
  const now = showPhoto(added); assert.notEqual(now.layout, "statement"); assert.deepEqual(assetsIn(now), ["photo"]); assert.equal(now.palette, "navy"); assert.equal(showPhoto(d), d); assert.equal(showPhoto(now), now);
});

test("the photo treatment we say is on is the one that's drawn", () => {
  const start = { v: 1 as const, template: "opportunity", format: "portrait" as const, palette: "navy", background: "simple-sun", text: samples("opportunity"), photos: photosOf("opportunity") };
  for (const l of layoutsFor(start)) { const d: Design = { ...start, layout: l.id }; for (const o of flat(compose(d, context(d)).ops)) if (o.op === "photo" && o.shape !== "logo") assert.equal(o.tone ?? "color", toneOf(d), l.id); }
});

test("backgrounds draw even when the words fill the whole graphic", () => {
  // Browsers refuse a circle smaller than nothing. This canvas doesn't, so check for it here.
  const c = createCanvas(108, 135).getContext("2d") as unknown as CanvasRenderingContext2D, arc = c.arc.bind(c); c.arc = (x, y, r, ...rest) => { assert.ok(r >= 0, "a circle smaller than nothing"); arc(x, y, r, ...rest); };
  for (const b of BACKGROUNDS) if (!b.file) for (const format of [FORMATS.square, FORMATS.story]) paint(c, { format, palette: palette("navy"), problems: [], ops: [{ op: "background", id: b.id, symbol: format.h, below: format.h }] }, FONTS, { photos: {} }, 0.1);
});

test("only photos that show count as used", () => {
  const d = { ...variations({ template: "opportunity", format: "portrait", text: samples("opportunity"), photos: {} })[0], photos: { photo: { asset: "a1" } }, background: "asset:b2:light" };
  assert.deepEqual(assetsIn({ ...d, layout: "below" }), ["a1", "b2"]); assert.deepEqual(assetsIn({ ...d, layout: "statement" }), ["b2"]);
});

test("words, links, dates and captions", () => {
  assert.deepEqual(words("Read *one book*, \"now\"").map((w) => w.t), ["Read", "one", "book,", "“now”"]); assert.equal(words("5 * 3").length, 3);
  // Stars mark the words a caption draws in color, and punctuation stays attached to them.
  assert.deepEqual(words("In *Kampala, Uganda*.").map((w) => [w.t, !!w.mark]), [["In", false], ["Kampala,", true], ["Uganda.", true]]);
  assert.equal(link("https://www.example.test/give/a-b/").map((w) => w.t).join(""), "example.test/give/a-b");
  assert.equal(longDate("2027-01-23"), "Saturday, January 23"); assert.equal(longDate("2027-02-31"), "");
  assert.equal(startCaption(templateById("delivery"), { title: "The laptops are *here*", where: "Nsukka" }), "The laptops are here");
});

test("exports are the sizes we post and print", () => {
  assert.deepEqual(pixels(FORMATS.portrait, FORMATS.portrait.post), { w: 650, h: 825 }); assert.deepEqual(pixels(FORMATS.portrait), { w: 1950, h: 2475 });
  assert.deepEqual(pixels(FORMATS.square), { w: 2160, h: 2160 }); assert.deepEqual(pixels(FORMATS.story), { w: 2160, h: 3840 }); assert.equal(pixels(FORMATS.poster).w, 2550); assert.equal(palette("nope").id, PALETTES[0].id);
});

test("every simple background is its own drawing in bright, pale and dark colors", () => {
  const simple = BACKGROUNDS.filter((b) => b.simple);
  assert.equal(simple.length, 8); assert.equal(new Set(BACKGROUNDS.map((b) => b.name)).size, BACKGROUNDS.length);
  // Each one is its own drawing, not a repeat of another.
  const look = (id: string, p: string) => { const c = createCanvas(108, 137), f = FORMATS.portrait; paint(c.getContext("2d") as unknown as CanvasRenderingContext2D, { format: f, palette: palette(p), ops: [{ op: "background", id, symbol: 700, below: f.h * 0.4 }], problems: [] }, FONTS, { photos: {} }, 0.1); return c.toBuffer("image/png").toString("base64"); };
  for (const p of ["bright-sky", "blush", "midnight"]) assert.equal(new Set(simple.map((b) => look(b.id, p))).size, simple.length, p);
});

test("a photo can be the background, and a drawn one is always a click away", () => {
  const start = { v: 1 as const, template: "delivery", format: "portrait" as const, palette: "bright-sky", background: "simple-hills", text: samples("delivery"), photos: photosOf("delivery") };
  for (const b of PHOTO_BACKGROUNDS) { const d = readDesign({ ...start, layout: b.layout, tone: b.tone })!; assert.equal(d.tone, b.tone); assert.equal(photoBackground(d)?.id, b.id); assert.deepEqual(compose(d, context(d)).problems, [], b.id); const back = anyBackground(d)!; assert.ok(back.list.some((x) => x.id === "simple-hills"), b.id); assert.equal(settle({ ...d, layout: back.layout, background: "simple-hills" }).background, "simple-hills"); }
  assert.ok(photoBackgroundsFor({ ...start, layout: "statement", photos: {} }).every((b) => !b.ready)); assert.equal(photoBackgroundsFor({ ...start, layout: "statement" }).length, PHOTO_BACKGROUNDS.length);
  for (const t of ["event", "event-recap"]) assert.equal(photoBackgroundsFor({ ...start, template: t, layout: "speaker" }).length, 0, "a call or a speaker is never a background");
});

test("words beside a photo never touch it", () => {
  for (const layout of ["tall", "rise", "mosaic"]) for (const t of TEMPLATES.filter((t) => t.layouts.includes(layout))) for (const format of t.formats) for (const cutout of [false, true]) {
    if (cutout && layout !== "rise") continue; const d: Design = { v: 1, template: t.id, format, layout, palette: "mint", background: "plain", text: samples(t.id), photos: photosOf(t.id) }, info = cutout ? { w: 700, h: 1100, cutout } : PHOTO, s = compose(d, { ...context(d), photos: Object.fromEntries(Object.keys(d.photos).map((id) => [id, info])) }), ops = flat(s.ops);
    for (const p of ops) if (p.op === "photo" && !cutout) for (const o of ops) if (o.op === "text") assert.ok(o.segs[0].x + o.w <= p.x || o.y <= p.y, `${layout} ${t.id} ${format}: ${o.segs[0].text}`);
    // A cut-out stands to the right, under the end of the headline.
    if (cutout) { const p = ops.find((o) => o.op === "photo")!; assert.ok(p.op === "photo" && p.lean === "right" && p.stand); }
  }
});

test("a caption sits at the bottom of a photo, with its starred words in color", () => {
  for (const t of TEMPLATES.filter((t) => t.layouts.includes("caption"))) for (const format of t.formats) for (const palette of ["matte-yellow", "matte-coral", "matte-navy", "matte-cream", "matte-ice"]) {
    const d: Design = { v: 1, template: t.id, format, layout: "caption", palette, background: "plain", text: { title: "A full classroom in *Kampala, Uganda*" }, photos: { photo: { asset: "a" } } }, s = compose(d, context(d)), ops = flat(s.ops), lines = ops.flatMap((o) => (o.op === "text" ? [o] : [])), photo = ops.find((o) => o.op === "photo"); assert.deepEqual(s.problems, []);
    assert.ok(photo?.op === "photo" && photo.shade?.dark && photo.h === s.format.h && lines.every((l) => l.y - l.size >= photo.shade!.bottom - 1)); assert.equal(new Set(lines.map((l) => l.color)).size, 2, palette); assert.ok(lines.every((l) => l.y > s.format.h * (format === "story" ? 0.55 : 0.6)));
    // Even over a white photo, both colors stay readable on the shade.
    for (const l of lines) assert.ok(contrast(l.color, "#5b5a58") >= 2.9, `${palette} ${l.color}`);
  }
});

test("people cut out of a photo line up with it and stay below the words", () => {
  const d: Design = { v: 1, template: "delivery", format: "portrait", layout: "block", palette: "matte-yellow", background: "plain", text: samples("delivery"), photos: { photo: { asset: "a" }, photo2: { asset: "b" } } }, made = (cut: object) => flat(compose(d, { ...context(d), photos: { photo: PHOTO, photo2: { ...PHOTO, ...cut } } }).ops);
  const ops = made({ cutout: true }), [photo, cut] = ops.flatMap((o) => (o.op === "photo" ? [o] : [])), last = Math.max(...ops.flatMap((o) => (o.op === "text" ? [o.y] : [])));
  assert.ok(photo.shape === "curve" && cut.over?.slot === "photo" && cut.over.top >= last && cut.x === photo.x && cut.y === photo.y && cut.w === photo.w && cut.h === photo.h);
  for (const other of [{}, { cutout: true, w: 900 }]) assert.equal(made(other).filter((o) => o.op === "photo").length, 1, "any other second photo is left out");
});

test("the engine doesn't depend on the rest of Bridge", () => {
  for (const f of readdirSync("src/graphics").filter((n) => n.endsWith(".ts"))) for (const [, from] of readFileSync(`src/graphics/${f}`, "utf8").matchAll(/from "([^"]+)"/g)) assert.ok(/^\.\/[\w-]+\.ts$/.test(from) || from === "qrcode", `${f} imports ${from}`);
});
