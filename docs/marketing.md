# Marketing

Marketing has two pages. **Studio** makes a graphic from words and photos. **Planner** shows what's going on Instagram and when.

Who can open it is set at `/team/access`. See [workspaces.md](workspaces.md).

Bridge doesn't post anything. A person approves each post, downloads it, and posts it.

## How it fits together

| Part | Where | Job |
| --- | --- | --- |
| Graphics engine | `src/graphics` | Turns a saved design into a picture. No React, database or Bridge code. See its own README. |
| Drawing in the browser | `src/components/graphics` | Loads fonts and photos, draws the preview, makes PNG, JPG and PDF files. Club posters use it too. |
| Rules | `src/lib/marketing/domain.ts` | Statuses, what has to be fixed before approval, moving posts. No database, so the tests and the screens share it. |
| Saving | `src/lib/marketing/store.ts` | Every write goes through here, and checks the rules again. |
| Ideas from Bridge | `src/lib/marketing/sources.ts` | Open activities, projects and published fundraisers that can fill in a first draft. Add a kind of record by adding a source. |
| Google Drive | `src/lib/marketing/drive.ts` | Saves a finished file. Off until it's set up. |

The browser draws the final file from the same code as the preview, so they always match. Files are drawn again when you
ask for them. Nothing full size is stored.

## What's saved

| Table | Holds |
| --- | --- |
| `MarketingPost` | The design (template, layout, colors, words, which photos), caption, picture description, status, day and time, link once posted, where the facts came from |
| `MarketingPreview` | A small picture of the post for the grid |
| `MarketingAsset` | A photo or background: who took it, whether it shows someone under 18, whether we may post it, who said so |
| `MarketingFile` | The picture itself, up to 4 MB, and a small copy |

Templates are code, not rows. A template is a set of rules that has to be tested in every shape, so a change to one should
go through review. Designs keep the template's ID and choices, so old posts can be opened again.
If a choice was replaced since, the post opens with the closest one, and has to be saved again before it can be approved.

Pictures are private. They only load for someone signed in with access to Marketing.

## Statuses

Draft → Approved → Published. "Scheduled" is an approved post with a day. It isn't stored, so it can't disagree.

- Changing the picture or caption of an approved post makes it a draft again. Changing the day doesn't.
- A post can't be approved with a missing photo, a blank caption, or a photo without a clear yes. If it shows someone under
  18, it also needs who gave permission and when.
- Taking back permission for a photo turns every approved post that uses it back into a draft.
- Published posts never move in the grid.

Posts already on Instagram are added by hand, with a photo and a date. Bridge never guesses what's there.

## Club posters

Club leaders get the `fundraiser` design on their Share page, with two layouts and a choice of colors. The words come from
the fundraiser, so a poster can't say something different. They can't reach the Studio, the Planner or its photos.

## Turning on Google Drive

Files go to `<your folder>/2027/01 January`. Saving a post again replaces its file.

1. In Google Cloud, turn on the Drive API for the project Bridge already signs people in with.
2. Sign in once as the account that owns the storage, allow only `drive.file`, and keep the refresh token. If the Google
   app is still in "Testing", tokens stop working after 7 days, so publish it first.
3. With that same permission Bridge can only reach folders it made. Have it make the folder, then keep that folder's ID.
4. Set `GOOGLE_DRIVE_REFRESH_TOKEN` and `GOOGLE_DRIVE_FOLDER_ID` next to the existing `GOOGLE_CLIENT_ID` and
   `GOOGLE_CLIENT_SECRET`.

A service account won't work with a personal Drive. Google gives those accounts no storage.

## Going live

The build runs one new migration, `20261225000000_marketing`. It only adds tables. `rollback.sql` beside it removes them,
along with every post and photo in them.

## Checking it

```bash
npm run test:marketing                       # rules and drawing, about a second
node scripts/marketing-sheet.mjs /tmp/sheets # every template in every shape, to look at
```

In a browser, against pretend data (three terminals):

```bash
node sandbox/services.mjs
node sandbox/run.mjs bridge
node sandbox/marketing.mjs /tmp/shots
```

If something else is using those ports, put `SANDBOX_OFFSET=20000` in front of all three.

## Not built

- **Posting for you.** Buffer's API can take an approved picture and caption. It needs a Buffer account and key.
- **Reading Instagram.** The grid is what's in Bridge, not a live copy of the account.
- **Carousels**, and removing the background from a photo. Photos that already have a see-through background work.
