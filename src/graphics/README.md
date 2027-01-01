# Graphics engine

Turns words and photos into finished graphics. It has no React, no database and no Bridge code in it, and a test keeps it that way.

```
design (saved JSON) → compose() → scene (positions and colors) → paint() → any canvas
```

- `compose()` picks text sizes, wraps lines and places everything. The same design always gives the same scene.
- `paint()` draws a scene. The Studio preview, the export and the tests all use it, so what you see is what you get.
- `variations()` makes different designs from the same words and photos. It only pairs things that go together.
- `readDesign()` checks a design that came from a browser.
- `openDesign()` opens one we saved, even if its layout, color or background was replaced since. When you take one away, add its closest match to `older.ts`.

No AI is involved. Everything is a rule you can read.

## Change the look

| To change | Edit |
| --- | --- |
| Colors | `palettes.ts`. Only Sunrise colors, which a test compares with `sunrise.css`. Cards can each have their own. |
| The brand name on graphics | Pass `brand.name` to `compose()`. It's hidden unless a design turns `signOff` on. |
| Fonts | The `Fonts` you pass to `paint()`. `display` is Sora and `text` is Inter. Headlines set in `caps` are Inter Black in capitals. Don't add other fonts. |
| Backgrounds | `backgrounds.ts`. The drawings are in `textures.ts` (the first collection) and `treatments.ts` (the second). `set` says which group the Studio shows one in. `snowy` is our own painting. `node scripts/background-sheet.mjs out.png` draws them all. |
| How photos are treated | `photos.ts`. Eleven treatments, from film to a two-ink print. |
| A layout | `layouts.ts`. Each kind of post has its own. Photos sit at exact places, and words are rows and columns of slots. |
| Info cards and the call to action | `parts.ts`. Each is its own piece, with its own color and style. |
| A template | `templates.ts`. Its fields, photos, layouts, shapes and first caption. |

Add a template by listing its fields and the layouts it may use. If club leaders should have it, set `clubs: true`.

## Rules every graphic follows

- Simple comes first. Automatic looks use only layouts marked `simple`, the "Simple and matte" backgrounds (`simple.ts`) and the matte colors (`MATTE` in `palettes.ts`). Everything else can still be picked by hand.
- A simple background is one idea in two or three flat colors: a sun, a wave, hills, mountains, houses, a city, a river or a flower. No fades, texture or small details.
- The three simplest photo layouts: `caption` (a full photo, dark only at the bottom, with a short white sentence), `caption-card` (the sentence on a card) and `block` (one flat color over a curved photo). In a caption, words with stars around them take the post's color. In `block`, a cut-out of the same photo as the second photo lets people rise out of its top edge.
- The headline ends in the top part of the graphic (`HEADLINE_ENDS` in `formats.ts`). Text shrinks to fit, and `compose()` says so when it can't.
- One heading size (`HEAD` in `layouts.ts`), at most three lines. Only long headlines are smaller.
- Volunteer opportunities are centered (`centered` on a template). Everything else starts on the left.
- The type never changes: white capitals for headlines, small plain Inter for the rest. Everything around it does. Color, background, photo treatment, layout and alignment all take turns.
- `FEED_MIX` sets the share: half bright, a quarter pale, an eighth medium and an eighth dark. Words are white on bright and deep colors, and a deep shade of the color on pale ones and on yellow (`tone`).
- Automatic looks keep a photo's own color. The other treatments can be picked by hand.
- Backgrounds come in sets (`SETS`). "Bright and bold" holds the first approved collection. "Places and nature" (`places.ts`) has a sun on the water, a breaking wave, mountains, a hillside city, a skyline, a river, petals, blooms, wavy lines and terrain. "Light, paper and words" has the rest.
- No background is one color from top to bottom. `partners.ts` pairs every color with a sky, a land, a deep and a spark color, and drawings use those below the words. Behind the words the base color is held steady (`veiled` in `backgrounds.ts`). "Solid" can be picked by hand, but automatic looks skip it.
- Backgrounds should look like something: a place, water, light, paper. Plain geometric shapes, checkerboards and bent grids are never picked automatically. The older ones are under "More backgrounds", or `retired`.
- A photo can be the background too (`PHOTO_BACKGROUNDS` in `variations.ts`): full, with a light leak, with motion, in two inks, as a one-color collage, or down one side.
- Backgrounds are light, texture and shape, drawn in `textures.ts`: grainy light, low light, window light, photocopy, map lines, oversized words, printed dots, torn paper, cut paper, quarter circles and slanted bands. Bold shapes stay below the words, and a background goes quiet behind words near the bottom.
- Photos can be in full color, film, black and white, one color, two colors, printed dots, photocopy or blurred (`TONES` in `photos.ts`). They can fill the graphic, or be torn, cut out, round, printed, or layered. Each layout lists the ones that suit it.
- Words go over a photo only when it has shade behind them. A full photo moves down until its focus point is clear of the headline, so words never cover a face.
- No cartoons. Our first drawings (`scenes.ts`) are `retired`: older posts still open with them, but nobody is offered them.
- A test paints every background and photo treatment and measures the contrast behind each white word.
- AMA wrap-ups show the whole picture of the call (`whole` on a photo), never a crop.
- One photo never appears twice in a graphic.
- Webinars use one layout, `speaker`. Only its colors, background and photo change.
- Automatic looks take turns through layouts, backgrounds and colors. The colors, layouts, backgrounds and photo treatments of the three latest planned posts go last.

## Look at it

```bash
node scripts/marketing-sheet.mjs /tmp/sheets
```

This draws every template in every shape. Add `--photos <folder>` to try your own photos. They stay on your computer.

To see a whole feed together, list some designs in a file and run:

```bash
node scripts/marketing-feed.mjs posts.json feed.jpg
```
