# Going live, and going back

Nothing here has been run. The live sites, database, Airtable and Givebutter are unchanged.

## Before anything ships

1. **Hack Club (HCB): settled.** Ticket and product sales are a yes (confirmed December 2026).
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

## Reminders, tracking and links

- `/admin/clubs/track` shows every club in the open project, who it's waiting on, and for how long. `/admin/clubs/links`
  has each club's personal link, grouped by liaison. Both use Airtable fields that already exist.
- A fundraiser is **committed** when it has a named leader, an idea, a date in one of the two rounds, and a page
  sent for review. High schools also need their advisor's yes. The rule, both rounds (February 1 to 26 and March 1 to 26,
  50 fundraisers each) and the $250 starting goal are in `src/lib/clubs/commit.ts`. Sign-up asks for the idea and the date,
  and setup then opens that page already started.
- The computer lab's `Campaign End` in Airtable is 2027-03-31 (changed December 27, 2026), so clubs can pick March.
- Directors see a card for every open project on Home, with its clubs and money. `/admin/clubs/projects` has every project.
  The rules for green, orange and red are in `src/lib/clubs/health.ts`: 90% of the plan or more, 60% or more, and less.
- Projects that are Active but not taking sign-ups are "closing out". `/admin/clubs/track?project=…` shows what each club
  owes, a message to send, and a place for its answer. Saving writes `Event Date`, `Reported Cents` and `Funds Submitted`
  in Teams History, and `Next Action` and `Next Action Date` in Teams. The rules are in `src/lib/clubs/close-out.ts`.
- The dated plan on To do and Home comes from `src/lib/clubs/plan.ts`. We ask clubs in the first week of the month before.
- `VIEW_AS_VOLUNTEER="director@…=volunteer@…"` in Bridge lets that director open their own volunteer account without
  signing out. Without it, nobody sees the button. It only works from the director's side. Anything done in that view
  counts as the volunteer account.
- This adds one migration, `20261227000000_club_first_date`: two optional columns on `ClubRegistration`.
- `vercel.json` runs `/api/cron/reminders` once a day at 21:00 UTC (4 PM in New York in winter). The rules are in
  `src/lib/clubs/follow-up.ts`: at most one email a day to a club's leaders and one to its advisor.
- Settings: `CRON_SECRET` (any long random text; without it the job answers 404), `CLUB_REMINDERS=1` (until then nothing
  is sent, and the job only lists what it would send), and optionally `HIGH_SCHOOL_CHAT_URL` for a separate high school chat.
- Turn it on in this order: deploy, set `CRON_SECRET`, read one day's list, then set `CLUB_REMINDERS=1`. To stop, unset it.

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
