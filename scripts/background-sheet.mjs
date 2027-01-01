// Draws every background on its own, so you can compare them.
//   node scripts/background-sheet.mjs <file.png> [background] [--colors sky,red]
import { writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { FONTS } from "./marketing-sheet.mjs";
import { backgroundById, BACKGROUNDS, FORMATS, paint, palette, palettesFor, SUGGESTED } from "../src/graphics/index.ts";

const args = process.argv.slice(2), at = args.indexOf("--colors"), colors = at < 0 ? null : args.splice(at, 2)[1].split(","), [out, only] = args;
const fits = (b) => palettesFor(b.id).filter((p) => SUGGESTED.some((s) => s.id === p.id)), f = FORMATS.portrait, w = 360, h = 450, list = (only ? [backgroundById(only)] : BACKGROUNDS.filter((b) => !b.file && !b.retired)).flatMap((b, i) => (only ? colors ?? SUGGESTED.map((p) => p.id) : [colors ? colors[i % colors.length] : fits(b)[(i * 4) % fits(b).length].id]).map((c) => [b, c]));
const per = 5, sheet = createCanvas(per * (w + 14) + 14, Math.ceil(list.length / per) * (h + 40)), c = sheet.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, sheet.width, sheet.height);
for (const [i, [b, id]] of list.entries()) {
  const one = createCanvas(f.w, f.h); paint(one.getContext("2d"), { format: f, palette: palette(id), ops: [{ op: "background", id: b.id, echo: "Changemaker", symbol: f.h * 0.55, below: f.h * 0.4 }], problems: [] }, FONTS, { photos: {}, blank: createCanvas });
  const x = 14 + (i % per) * (w + 14), y = Math.floor(i / per) * (h + 40) + 8; c.drawImage(one, x, y, w, h); c.fillStyle = "#333"; c.font = "16px sans-serif"; c.fillText(`${b.name} / ${palette(id).name}`, x, y + h + 20);
}
writeFileSync(out, sheet.toBuffer("image/png"));
