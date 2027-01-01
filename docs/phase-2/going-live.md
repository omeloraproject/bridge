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
- Clubs from before Bridge still have to settle their holiday fundraisers, even when their project is taking new clubs.
  They're the Teams History rows whose Key starts with `phase1:`. A project that is Active but not taking sign-ups lists every club it had. `/admin/clubs/track?project=…` shows what each club
  owes, a message to send, and a place for its answer. Saving writes `Event Date`, `Reported Cents` and `Funds Submitted`
  in Teams History, and `Next Action` and `Next Action Date` in Teams. The rules are in `src/lib/clubs/close-out.ts`.
- Only a project with a `Club Target` counts toward the February and March plan.
- Each shared fundraiser can have its own Instagram group chat, chosen under Fundraising, Chats. Without one, its clubs get the
  high school chat, then the project's chat, then `GROUP_CHAT_URL`. This adds one migration, `20261231010000_event_chat`.
- The Executive Director can assign an application to a director from its window. It writes `Assignee` in Applications.
- New volunteer applications go to the Volunteer Director. When there are several, they take turns by application number. After launch, the Executive Director enters that person's
  email at the top of Review Applications, or several separated by commas. They need one of the director roles in Airtable. Waiting applications with nobody
  assigned become theirs, and they get one email asking for a review within a week. `vercel.json` runs `/api/cron/applications`
  once a day at 13:00 UTC for new ones, with the same `CRON_SECRET`. Nothing is assigned until someone is chosen. This adds one
  migration, `20270101000000_volunteer_director`: a small settings table, and the total ticket goal on a shared event.
- The Ice Skating Fundraiser is on Saturday, January 30, 2027. It aims for about $2,000 from 200 tickets, and isn't part of
  February's $10,000. The live event was moved to January 30 on January 1, 2027, with 20 tickets per club. After launch, set
  "Total ticket goal" to 200. It supports the two holiday projects. 200 is a goal ($2,000 after the venue, or 233 tickets to cover the 7% as well), and the event goes ahead either way, so leave "Minimum tickets needed" empty. Its web address keeps "january-26". The day is locked once a club has joined.
- Its clubs aim for 20 tickets each, so 10 clubs reach 200. A Team Fundraiser counts when it reaches the ticket goal set on its
  Fundraiser. There's no separate number. Each club is reserved 25 tickets, so a 300-person rink fits 12 clubs.
- While a Fundraiser's registration is open, invited clubs are due a follow-up after 3 days instead of 7. Clubs are asked for
  their first five tickets within two days of going live, and the chat's Monday post asks officers to sell 5 each.
- A new Fundraiser's dates come from `startingDates` in `src/lib/clubs/event-rules.ts`: registration closes 11 days before,
  advisor details are due 7 days before, and the deposit 3 days before. It can't open with those out of order.
- Once Bridge is live, club follow-ups stay in Bridge only. Close the holiday follow-up task in Notion then, not before.
- Both public forms save answers on the person's device until the form goes through (tickets: until they've paid), for up to
  seven days. It's in Sunrise, `src/forms/draft.tsx`. Bridge and Fundraise need Sunrise 0.11.41, which is in each `vendor` folder.
- The handbook is a page on the website, `/handbook`, and it's public. Keep names, private contacts and chat links out of it.
- To do also lists invited clubs that haven't joined a week after their link was sent (`src/lib/clubs/invites.ts`), and proceeds
  that clubs in completed projects reported but we haven't received (`src/lib/clubs/numbers.ts`).
- To do and Home count the same things, from `src/lib/clubs/todo.ts`. Add anything new that waits on staff there.
- Approving or rejecting an application is one request. The volunteer's record and email follow on the server, so closing the
  page can't lose them. Pages opened before the deploy still send two requests, and both still work.
- Contacts can fall back to `Club Instagram` in Teams, which already exists in Airtable.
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
`node sandbox/event.mjs` walks through one shared fundraiser, and `node sandbox/forms.mjs` tries to break the two public forms, then
leaves them open to try.

## Known, not changed

- Apple Pay inside the donation form needs our domain registered with Givebutter.
- Bridge is on React 18. The next major Next.js version drops it.
