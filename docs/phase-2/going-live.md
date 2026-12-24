# Going live, and going back

Nothing here has been run. The live sites, database, Airtable and Givebutter are unchanged.

## Before anything ships

1. **Ask Hack Club (HCB)** whether ticket and product sales through Givebutter are fine under their sponsorship. We found
   no written rule either way. Donation pages work the way Phase 1 did. If the answer is no, turn off the ticketed and
   preorder ideas at `/admin/clubs/catalog`.
2. **Check Givebutter with the real key.** The code sends PATCH to update a campaign because the live site already does;
   their docs say PUT. Also confirm the account can create ticketed campaigns and set item limits through the API.
3. **Take a database snapshot** in Neon (a branch from now). That is the way back for step 1 below.

## Order

| Step | What | Settings | Way back |
| --- | --- | --- | --- |
| 1 | Deploy Bridge. Its build adds the new `Club*` tables. It changes no existing table. | `CLUBS_ENABLED=1`, `CLUB_ADMIN_EMAILS`, `GIVEBUTTER_API_KEY`, `RESEND_API_KEY`, `GROUP_CHAT_URL` (Instagram invite link) | Unset `CLUBS_ENABLED`. Every club page turns off. The empty tables can stay. |
| 2 | Deploy Fundraise pointing at Bridge's database. Don't run its own migrations there. | `DATABASE_URL` (Bridge's), `CLUBS_ENABLED=1`, `GIVEBUTTER_WEBHOOK_SECRET`, `GROUP_CHAT_URL` | Restore the old `DATABASE_URL`, unset `CLUBS_ENABLED`. |
| 3 | One real purchase, on purpose: a staff member registers a test club, publishes a $1 item, buys it, refunds it. Check it shows once, then as refunded. | | Close the fundraiser. |
| 4 | Send old sign-up links to Bridge. | Fundraise: `CLUBS_MOVED=1` | Unset it. |
| 5 | Deploy the website. Its buttons lead to Bridge, so it goes last. | | Redeploy the last version. |
| 6 | Hand out liaison and club links. | | |

**Before step 2**, check what Fundraise's own database holds that Phase 1 still uses (sign-in codes and unfinished
sign-ups). Anything still needed has to be copied to Bridge's database first, or people get signed out.

Later, if you want leaders in Member History: `node scripts/setup-club-fields.mjs` shows the change, `--apply` makes it,
then set `LEADER_STINTS=1`.

## Decisions, and why

| Decision | Why |
| --- | --- |
| Clubs live in Bridge, not Fundraise | One account for volunteers and leaders. Fundraise becomes public pages only. |
| Airtable keeps people and clubs, Postgres keeps drafts and payments | Payments need unique keys and locks. Staff keep the tables they know. |
| Buyers check out on Givebutter for tickets and orders | It handles cards, limits and receipts. We never see card details. |
| A payment counts only when Givebutter's signed message arrives | A browser can't mark something paid. The same message twice counts once. |
| Staff approve each fundraiser, leaders press publish | One check before money, and the club picks its moment. |
| Venue costs are requests, not payments | Nothing in the code can spend money or book a place. |
| People isn't renamed to Members | Many scripts and Airtable automations use the name. The screens already say what people expect. |
| Leaders stay in Captains History for now | It works today. Member History needs the field above first. |
| No revenue estimates anywhere | We don't have the numbers to back them up. |

## Trying it without touching anything real

`localhost:4010` lets you see Bridge as anyone without a code, and `localhost:4010/codes` tests the code email. Neither is part of the deployed app.
In `bridge`, each in its own terminal: `node sandbox/services.mjs`, `node sandbox/run.mjs bridge`,
`node sandbox/run.mjs fundraise`, `node sandbox/run.mjs site`. Open http://localhost:4010 for a pretend inbox, Airtable
and Givebutter. `node sandbox/journeys.mjs` clicks through everything; restart `services.mjs` first so it starts clean.

## Known, not changed

- Fundraise reads an Airtable table called "Group Chats" (`src/lib/fundraise/tables.ts`). The live base calls it "Team Chats".
- Apple Pay inside the donation form needs our domain registered with Givebutter.
- Bridge is on React 18. The next major Next.js version drops it.
