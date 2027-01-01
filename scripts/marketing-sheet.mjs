// Draws every template so you can look at them side by side.
//   node scripts/marketing-sheet.mjs <folder> [template] [--photos <folder>] [--seed 3]
// Photos stay on this computer. Without --photos it uses the club photos already on the site.
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import { compose, FORMATS, measureWith, paint, templateById, TEMPLATES, variations, backgroundById, layoutById } from "../src/graphics/index.ts";

// Each weight gets a name of its own. Under one name, this canvas draws every weight as the heaviest.
const font = (pkg, weights) => Object.fromEntries(weights.map((w) => { const name = `Sheet-${pkg}-${w}`; GlobalFonts.registerFromPath(`node_modules/@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`, name); return [w, name]; }));
export const FONTS = { display: font("sora", [400, 600, 700, 800]), text: font("inter", [400, 500, 600, 700, 900]) };

const measure = measureWith(createCanvas(10, 10).getContext("2d"), FONTS), loaded = new Map();
const picture = async (path) => { if (!loaded.has(path)) { const source = await loadImage(path); loaded.set(path, { source, w: source.width, h: source.height, cutout: /cutout/.test(path) }); } return loaded.get(path); };
export async function draw(design, files, scale = 1) {
  const photos = Object.fromEntries(await Promise.all(Object.entries(files).filter(([slot]) => design.photos[slot]).map(async ([slot, path]) => [slot, await picture(path)])));
  const file = backgroundById(design.background).file, scene = compose(design, { measure, photos, brand: { name: "Omelora" } }), f = FORMATS[design.format];
  const canvas = createCanvas(Math.round(f.w * scale), Math.round(f.h * scale));
  paint(canvas.getContext("2d"), scene, FONTS, { photos, blank: createCanvas, background: file ? await picture(`public${file}`) : undefined }, scale);
  return { canvas, scene };
}
export const examples = (template) => Object.fromEntries(template.fields.map((f) => [f.id, f.id === "link" ? "https://fundraise.omelora.org/give/riverside-key-club-movie-night" : f.example]));

if (process.argv[1]?.endsWith("marketing-sheet.mjs")) {
  const args = process.argv.slice(2), flag = (n) => { const i = args.indexOf(n); return i < 0 ? undefined : args.splice(i, 2)[1]; };
  const folder = flag("--photos") ?? "public/photos", seed = Number(flag("--seed") ?? 1), [out, only] = args; mkdirSync(out, { recursive: true });
  const all = readdirSync(folder).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).map((f) => join(folder, f)), cut = all.find((f) => /cutout/.test(f)), plain = all.filter((f) => f !== cut);
  for (const template of only ? [templateById(only)] : TEMPLATES) for (const format of template.formats) {
    const files = Object.fromEntries(template.photos.map((s, i) => [s.id, /Portrait|Speaker/.test(s.label) && cut ? cut : plain[(i + TEMPLATES.indexOf(template)) % plain.length]]));
    const photos = Object.fromEntries(template.photos.map((s) => [s.id, { asset: s.id }])), list = variations({ template: template.id, format, text: examples(template), photos }, { count: 8, seed });
    const f = FORMATS[format], w = 400, h = Math.round((w * f.h) / f.w), sheet = createCanvas(4 * (w + 16), Math.ceil(list.length / 4) * (h + 40)), c = sheet.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, sheet.width, sheet.height);
    for (const [i, d] of list.entries()) {
      const { canvas, scene } = await draw(d, files), x = (i % 4) * (w + 16), y = Math.floor(i / 4) * (h + 40); c.drawImage(canvas, x, y, w, h);
      c.fillStyle = scene.problems.length ? "#c00" : "#333"; c.font = `15px ${FONTS.text[500]}`; c.fillText(`${layoutById(d.layout).id} / ${d.palette} / ${d.background} ${scene.problems.join(" ")}`, x, y + h + 20);
    }
    writeFileSync(join(out, `${template.id}-${format}.jpg`), sheet.toBuffer("image/jpeg", 82)); console.log(template.id, format, list.length);
  }
}
