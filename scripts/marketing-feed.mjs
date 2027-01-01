// Draws a list of posts together in a 3-column grid, the way they'd look on Instagram.
//   node scripts/marketing-feed.mjs <posts.json> <out.jpg> [--each <folder>]
// The file is a list of { name, design, files: { photo: "path" } }. Photos stay on this computer.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { FORMATS, pixels, readDesign } from "../src/graphics/index.ts";
import { draw } from "./marketing-sheet.mjs";

const args = process.argv.slice(2), flag = args.indexOf("--each"), each = flag < 0 ? null : args.splice(flag, 2)[1], [list, out] = args, home = dirname(resolve(list));
const posts = JSON.parse(readFileSync(list, "utf8")), w = 650, h = 825, gap = 10, sheet = createCanvas(3 * w + 2 * gap, Math.ceil(posts.length / 3) * (h + gap) - gap), c = sheet.getContext("2d");
c.fillStyle = "#ffffff"; c.fillRect(0, 0, sheet.width, sheet.height); if (each) mkdirSync(each, { recursive: true });
for (const [i, post] of posts.entries()) {
  const design = readDesign({ v: 1, format: "portrait", ...post.design }); if (!design) throw new Error(`${post.name}: that isn't a design the Studio can make.`);
  const files = Object.fromEntries(Object.entries(post.files ?? {}).map(([slot, path]) => [slot, resolve(home, path)])), { canvas, scene } = await draw(design, files, FORMATS.portrait.post);
  if (scene.problems.length) console.log(post.name, scene.problems.join(" ")); c.drawImage(canvas, (i % 3) * (w + gap), Math.floor(i / 3) * (h + gap), w, h);
  if (each) writeFileSync(join(each, `${String(i + 1).padStart(2, "0")}-${post.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`), canvas.toBuffer("image/jpeg", 93));
}
writeFileSync(out, sheet.toBuffer("image/jpeg", 92)); console.log(posts.length, "posts at", Object.values(pixels(FORMATS.portrait, FORMATS.portrait.post)).join(" by "));
