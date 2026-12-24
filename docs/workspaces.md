# The team side of Bridge

People with a department get a switcher at the top of the menu. Everyone else has the menu they always had.

| Department | Opens | What it has |
| --- | --- | --- |
| Overview | `/team` | One line per department the person has. Counts only. |
| Marketing | `/marketing/studio` | Studio and Planner. See [marketing.md](marketing.md). |
| Volunteers | `/dashboard` | Reviewing applications and hours, the roundup |
| Volunteers, with records | `/volunteers` | Also every volunteer's hours, and creating or editing activities |
| Fundraising | `/admin/clubs` | Approving clubs and fundraisers, and every club's money. This is what "staff" has always meant. |
| Projects | `/team/projects` | A list to look at. Projects are still edited in Airtable. |

"My work" (their own activities and hours) and "My club" are separate from the departments.

## Who has what

The Executive Director always has everything, and picks for everyone else at `/team/access`.

1. **Executive Director** in Airtable: everything. Can't be locked out.
2. **A saved choice** (`TeamAccess`, one row per email): exactly what's checked, even if that's nothing.
3. **Their role's usual access**, if nobody chose: Track Director gets Volunteers with records, Chapter Director gets
   Volunteers. That's what they had before.
4. `CLUB_ADMIN_EMAILS` still adds Fundraising.

No other job title gives anything. A Marketing Director has to be given Marketing once. All of this is in
`src/lib/team/permissions.ts`.

**Fundraising is the one to be careful with.** It opens every club. Marketing doesn't: it can only read what's already
on a fundraiser's public page.

## How it's enforced

Menus come from the session. Protection doesn't. Every page, API route and action asks `src/lib/team/guard.ts`, which reads
Airtable and the database on that request, so taking access away works at once. Menus catch up within five minutes.

- Pages someone can't open look like pages that don't exist.
- `tests/team.test.ts` fails if a page, route or action on the team side has no check.
- Applications can also be opened by whoever Airtable names as the reviewer, director or not. They see only theirs.

## Adding a department

1. Add it to `DEPARTMENTS`, `PERMISSION_INFO` and `DEPARTMENT_HOME` in `permissions.ts`, and its pages to `departmentAt`.
2. Give it a menu and an icon in `src/components/navigation.ts`.
3. Start each page with `requirePermission("name", "/its/path")`, and each route or action with `allowed("name")`.
4. Add a line to `src/lib/team/overview.ts` if something can be waiting there.

## Going live

The build runs `20261226000000_team_access`. It adds one table and changes nothing else. `rollback.sql` beside it removes the
table, and everyone goes back to their role's usual access.

Then sign in as the Executive Director, open **Overview → Who sees what**, and give the Marketing Director Marketing.

## Checking it

```bash
npm run test:team
node sandbox/workspaces.mjs /tmp/shots   # with the sandbox running, see marketing.md
```

The second one signs in as each kind of person, types in every team address, calls every team API, and sends the Executive
Director's own save again as someone else.
