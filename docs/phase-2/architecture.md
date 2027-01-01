# Phase 2: how clubs, fundraisers and money work

Three sites, one account.

| Site | Job | Who signs in |
| --- | --- | --- |
| omelora.org | Explains the mission. Projects, impact, ways to help. | Nobody |
| bridge.omelora.org | Registration, club workspaces, fundraiser setup, review, reporting, volunteering. | Volunteers, club leaders, staff |
| fundraise.omelora.org | Public fundraiser pages, posters' QR destination, payment webhook. | Nobody |

## Where data lives

**Airtable stays the record of people and relationships.** People, Captains, Teams, Teams History (a club in a
project), Recruitments (prospects and applications), Advisors, Liaisons, Projects, Donations. Nothing there is moved,
renamed or deleted.

**Postgres holds the operational detail Airtable is bad at:** drafts, review states, ticket items, payments, order
lines, event costs, the event log. These need transactions, unique keys and row locks. One database is shared by Bridge
and Fundraise, and Bridge owns its migrations.

Summaries flow one way, from Postgres to Airtable:

| When | Airtable gets |
| --- | --- |
| Someone verifies a registration | a Recruitments row (`application:<hash>`, Pending review) |
| The registration is approved | Teams (if new), Captains, Captains History, Teams History |
| A fundraiser is published | a Team Fundraisers row with its slug and Givebutter campaign ID |
| A payment succeeds | a Donations row, exactly as in Phase 1, so public totals keep working |
| Staff save what a club from the older site raised | its Teams History row, and Money Collected on its one Team Fundraisers row, unless someone typed a different amount there |
| A shared event opens, changes, gains a club or closes, and once a day | one Fundraisers row, found by `Bridge Event` (the event's slug): dates, place, status, clubs, goal, money and attendance. Each club's Team Fundraisers row gets `Collected Online`, `Kept Online` and `People Who Came`. Solo fundraisers get the two money fields once a day |

Bridge never writes a Fundraisers row's Summary, Photos, Photo Permission, Notes, Other Money or Other Costs. Those belong
to people (`src/lib/clubs/event-record.ts`). Cash taken at the door goes in Other Money, because Bridge replaces Money
Raised with what was paid online. Bridge fills in Money Status only when it's blank, every online payment has reached the
bank and there's no Other Money. If someone adds cash after that, Bridge changes its own Received to Reported, once, so a
person confirms the cash. An answer a person chose always stays. A name someone typed stays, and so does a head count that's higher than the door list.

`Bridge Last Saved` is a note Bridge keeps for itself on the row. It records what Bridge wrote last time, so a later run
can tell its own values from a person's and finish an edit that was made while Airtable was down. Please don't edit it.

Ticketed and multi-club events start in Bridge, which makes their Fundraisers row. Never add a second row for one by hand.
If a row with no `Bridge Event` has the same start date and shares a club, a project or a similar name, the event's page
shows a warning
with a link to it. Bridge never merges or deletes rows.

These totals are formulas and rollups in Airtable, and Bridge doesn't write them:

| Table | Totals | Views |
| --- | --- | --- |
| Fundraisers | Total Raised (Money Raised plus Other Money), Money Kept (less Money Spent and Other Costs), Project Count, Clubs Add Up To, Still Needed (also flags a total that doesn't match its Team Fundraisers) | Project money by year |
| Team Fundraisers | Club Total, Club Kept (Kept Online plus Money Collected, less Money Spent), Projects in Fundraiser | Money by project |
| Projects | Raised by Our Fundraisers, Raised by Clubs, Total Raised by Fundraisers, and the same three for what was kept | Money raised, Okay to post |
| Partnerships | | Okay to post |

Other Money on an event with several projects isn't split between them. A refund can take a day to appear in Airtable.

**Goal** is the ticket target times what one ticket leaves after the venue's planned cost and our sponsor's 7%. It stays as
it was once the event's day has passed, so the venue's final bill changes Money Kept and never the goal.

**Kept Online** is a club's Collected Online less its venue, processing and sponsor costs, and 0 when it canceled. The
sponsor's share is worked out once for the event and split to the cent (`keptOnline` in `src/lib/clubs/project-money.ts`), so
the clubs always add up to Money Raised less Money Spent.

**Bridge shows the same totals as Airtable.** The event's page, the project cards and Results add what only Airtable knows:
Other Money, Other Costs and fundraisers entered by hand (`otherMoney` in `src/lib/clubs/other-money.ts`). The same rules
apply as in Airtable's formulas. A canceled row doesn't count. A row with one project counts in full, less what Bridge already
has for its clubs. With several projects, each club counts toward its own, and anything left over is shown as not credited to
one project. Money counts as raised when Money Status is Received, and as reported until then. Airtable's project totals
include both. Like Money Kept, nothing counts as kept until Money Spent is filled in, and an unknown cost or total is
named instead of shown as $0. Costs on an event come out of its unconfirmed cash first. A donation for no project in
particular is added to the amount not credited to one project. Airtable's own totals leave out donations made outside a
fundraiser, so Results says so, along with anything clubs reported that isn't on their Team Fundraisers rows
(`onlyInBridge`). Edits made in Airtable take up to a minute to show.

**Photo Permission** left blank means nobody has asked yet, so the photo must not be posted. That's true in every table.
Programs also has an optional End Date, for programs longer than a day.

If Airtable is down when an event changes, the change is still saved in Bridge. The event's page says Airtable is behind and
has a button to update it. The daily run catches up too. If Airtable can't be read at all, the event's page still opens with
what Bridge has, and says what it can't show.

**After an event.** Once the day has passed, only the venue's cost per ticket can still change, from the event's page. Each
club's total and both Airtable tables follow. Photos and feedback are logged apart (`photos_sent`, `feedback_sent`), so a
club that only left a comment is still asked for photos, and To do lists the event for 14 days. A club can see and remove
photos it has sent. The event's page reads the photos fresh from Airtable, because
Airtable's links to them expire.

## The journey

1. **Register once.** `/join/<project>` or `/join`. Name, club, school, and whether the school allows online payments.
   A six-digit code proves the email. The answers are saved first, so an interrupted sign-up resumes.
2. **Approval.** The first leader using their club's own invite link gets in at once. Everyone else waits for staff.
   While waiting they see where things stand. A new club gets its workspace once it's approved, so a duplicate or
   mistaken sign-up never creates a Team.
3. **Activate.** One page: the policy, school permission, phone access, advisor. About two minutes.
4. **Choose a fundraiser.** Four questions rank the catalog. Reasons are shown, never revenue estimates.
5. **Set it up.** The form changes with the type: tickets, products or donations.
6. **Preview, submit, review.** Staff approve or ask for changes.
7. **Publish.** The leader publishes when they're ready, once their school has said yes. This creates the Givebutter campaign and items, then the public page. Safe to run again if it stops halfway.
8. **Share, sell, hand out.** Posters, square and story graphics, captions, order list.
9. **Close.** The page stops selling. Money is tracked until it's in the bank.

A returning club signs in and joins the next project in one click. It never registers again.

## Fundraiser states

`draft → in_review → approved → published → ended`, with `changes_requested` returning to the leader and `cancelled`
possible at any point before `ended`. Every change goes through `canMove()` in `src/lib/clubs/domain.ts`.

## Who can do what

Checked on the server for every page and action, never from the session's cached copy.

| | Leader | Advisor | Staff | Volunteer |
| --- | --- | --- | --- | --- |
| See a club's workspace | own club | own club | all | no |
| Edit, submit, invite leaders | own club | no | yes | no |
| Publish something staff approved | own club | no | yes | no |
| Approve, ask for changes, decide on costs | no | no | yes | no |

"Staff" means Executive Director or an address in `CLUB_ADMIN_EMAILS`. A person with no People row (a club leader who
isn't a volunteer) can only open club pages. `auth.config.ts` enforces that before any page loads.

## Money words

| Word | Meaning |
| --- | --- |
| Goal | What the club hopes for. Never shown as a result. |
| Collected | Successful online payments, minus refunds. |
| Fees | Payment processing not covered by the buyer. |
| Event costs | Approved venue or supply costs. |
| Net | Collected − fees − approved costs. |
| In the bank | Payments whose payout has been paid, minus fees and refunds. A refund still costs its fee. |
| Reported (Phase 1) | What a club told us it raised. Not verified. |

All amounts are whole cents.

## Digital-only policy

Applies to fundraisers made in Bridge. Phase 1 records, pages and totals are untouched and stay on the old rules.
Policy text and version live in `src/lib/clubs/policy.ts`. The version each club accepted is saved with who and when.
