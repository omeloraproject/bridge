# Graphics engine

Turns words and photos into finished graphics. It has no React, no database and no Bridge code in it, and a test keeps it that way.

```
design (saved JSON) → compose() → scene (positions and colors) → paint() → any canvas
```

- `compose()` picks text sizes, wraps lines and places everything. The same design always gives the same scene.
- `paint()` draws a scene. The Studio preview, the export and the tests all use it, so what you see is what you get.
- `variations()` makes different designs from the same words and photos. It only pairs things that go together.
- `readDesign()` checks a design that came from a browser.

No AI is involved. Everything is a rule you can read.

## Change the look

| To change | Edit |
| --- | --- |
| Colors | `palettes.ts`. The tests check every pair for contrast. |
| The brand name on graphics | Pass `brand.name` to `compose()`. It's hidden unless a design turns `signOff` on. |
| Fonts | The `Fonts` you pass to `paint()`. `display`, `text` and `serif` are jobs, not font names. |
| Backgrounds and decorations | `backgrounds.ts`, `decor.ts` |
| A layout | `layouts.ts`. Rows and columns of slots, as plain data. |
| A template | `templates.ts`. Its fields, photos, layouts, shapes and first caption. |

Add a template by listing its fields and the layouts it may use. If club leaders should have it, set `clubs: true`.

## Look at it

```bash
node scripts/marketing-sheet.mjs /tmp/sheets
```

This draws every template in every shape. Add `--photos <folder>` to try your own photos. They stay on your computer.
