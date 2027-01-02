import { heads, roster, sheet } from "../src/lib/clubs/guest-rules.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { clubSpots, collectedBy, clubTrouble, costOpen, eventProblems, eventSteps, extraForFee, goalLine, goNoGo, joinState, perTicket, startingDates, type EventFacts } from "../src/lib/clubs/event-rules.ts";
import { costsOf, moneyFor, nextStep, ticketsSold } from "../src/lib/clubs/domain.ts";
import { due, personalMessage, position, type ClubState, type FundraiserState } from "../src/lib/clubs/follow-up.ts";
import { canSendPhotos, isJpeg } from "../src/lib/clubs/photo-rules.ts";
import { addUp, airtableLines, giftProject, keptOnline, keptText, onlyInBridge, withoutTotal } from "../src/lib/clubs/project-money.ts";
import { eventRecords, isBehind, SAVED, twinOf, whatChanged, type Fields } from "../src/lib/clubs/event-record-rules.ts";
import { groupPosts } from "../src/lib/clubs/group-posts.ts";
import { commitment } from "../src/lib/clubs/commit.ts";

const skate: EventFacts = {
  title: "Ice Skating Fundraiser", description: "Skate with us. What's left after rink admission goes toward our project.", buttonText: "Get skate tickets", projectIds: ["a"], eventDate: "2027-01-26", startTime: "17:00", endTime: "19:00", location: "Main Rink", ticketName: "Admission and skates",
  priceCents: 2000, costCents: 1000, capacity: 250, ticketsPerClub: 40, ticketGoal: 30, minTickets: 100, joinBy: "2027-01-15", advisorBy: "2027-01-19", decideBy: "2027-01-22", depositDue: "2027-01-23", waiverUrl: null, waiverGroup: null, cancellation: "You'll get your money back.",
};
const paid = (quantity: number, more = {}) => ({ grossCents: quantity * 2000, feeCents: 0, refundedCents: 0, settledAt: null, lines: [{ itemId: "t", quantity }], ...more });
const page = (more: Partial<FundraiserState> = {}): FundraiserState => ({ id: "f", title: "Ice Skating Fundraiser", kind: "ticketed", status: "published", paused: false, createdOn: "2027-01-08", changesOn: null, submittedOn: "2027-01-08", approvedOn: "2027-01-08", publishedOn: "2027-01-10", endedOn: null, eventDate: "2027-01-26", orderDeadline: null, advisorOkOn: "2027-01-09", collectedCents: 28000, goalCents: 60000, payments: 9, unfulfilled: 0, event: { sold: 14, goal: 30, where: "Main Rink at 5 PM", advisorBy: "2027-01-19", named: true }, ...more });
const club = (f: FundraiserState): ClubState => ({ teamId: "t", name: "Test Club", projectEnd: "", highSchool: true, advisorEmail: "a@example.test", advisorDecision: "yes", advisorDecidedOn: "2027-01-09", advisorChecks: true, schoolOk: true, joinedOn: "2027-01-05", activatedOn: "2027-01-05", remindersOff: false, fundraisers: [f] });

test("a $20 ticket at a $10 rink raises $8.60, and one that costs too much raises nothing", () => {
  assert.equal(perTicket(2000, 1000), 860); assert.ok(perTicket(2000, 1900) < 0);
});
test("covering the sponsor's fee takes more tickets than the goal", () => {
  const e = { ticketTarget: 200, ticketGoal: 20, priceCents: 2000, costCents: 1000 }; assert.equal(extraForFee(e), 33); assert.ok(233 * 860 >= 200_000 && 232 * 860 < 200_000);
  assert.match(goalLine(e), /200 tickets earns \$2,000 .*7% fee as well, sell 33 more, for 233 in total across 12 clubs/);
});
test("the rink's price comes off each club's own total, and refunded tickets cost nothing", () => {
  const f = { unitCostCents: 1000, costs: [{ amountCents: 500, status: "approved" }, { amountCents: 900, status: "requested" }], payments: [paid(2), paid(3), paid(1, { refundedCents: 2000 })] };
  const m = moneyFor(f.payments, costsOf(f));
  assert.equal(ticketsSold(f.payments), 5); assert.equal(m.collected, 10000); assert.equal(m.costs, 5500); assert.equal(m.net, 10000 - 700 - 5500);
  assert.equal(moneyFor(f.payments, costsOf({ ...f, unitCostCents: 0 })).costs, 500, "a club's own fundraiser is unchanged");
});
const afterwards = { ...skate, status: "ended", eventDate: "2027-01-30", ticketTarget: 200 }, part = (n: number, more = {}) => ({ teamId: `team${n}`, projectId: "a", airtableId: `page${n}` as string | null, status: "ended", unitCostCents: 1000, payments: [paid(5)], costs: [], came: 4, ...more });
test("Airtable gets the same totals as the event's page, and keeps what people added", () => {
  const clubs = [part(1), part(2), part(3, { status: "cancelled", came: 1 }), part(4, { airtableId: null, payments: [], came: 0 })];
  const { event: next, pages } = eventRecords(afterwards, clubs, { Clubs: ["team3", "byHand"], "Team Fundraisers": ["page3"], Projects: ["other"] });
  assert.equal(next["Money Raised"], 200); assert.equal(next["Money Spent"], 114); assert.equal(Number(next["Money Raised"]) - Number(next["Money Spent"]), moneyFor([paid(10)], [{ amountCents: 10000, status: "approved" }]).net / 100);
  assert.equal(next.Goal, 1720, "200 tickets at $8.60, after the rink and our sponsor"); assert.equal(next.Status, "Completed"); assert.equal(next["People Who Came"], 8); assert.equal(next["Fundraiser Name"], `${skate.title} 2027`);
  assert.deepEqual(next.Clubs, ["byHand", "team1", "team2"], "a cancelled club comes off, and one linked by hand stays"); assert.deepEqual(next["Team Fundraisers"], ["page1", "page2"]); assert.deepEqual(next.Projects, ["other", "a"]);
  assert.deepEqual(whatChanged({ ...next, Clubs: ["team2", "team1", "byHand"] }, next), {}, "the same clubs in another order isn't a change"); assert.deepEqual(whatChanged({ ...next, "Money Raised": 180 }, next), { "Money Raised": 200 });
  for (const k of ["Summary", "Photos", "Photo Permission", "Notes", "Other Money", "Other Costs"]) assert.ok(!(k in next), k);
  assert.deepEqual(pages.get("page1"), { "Collected Online": 100, "Kept Online": 43, "People Who Came": 4 }); assert.equal(pages.get("page3")!["Kept Online"], 0); assert.equal(pages.get("page3")!["Collected Online"], 0, "a cancelled club's money goes back");
  assert.equal(eventRecords({ ...afterwards, status: "cancelled" }, clubs.map((c) => ({ ...c, status: "cancelled" }))).event.Status, "Canceled");
});
test("an edit Airtable missed is finished later, and names people chose stay", () => {
  const before = { ...afterwards, status: "open", title: "Skating", projectIds: ["old"] }, first = eventRecords(before, []).event, later = { ...before, title: "Ice Night", projectIds: ["new"] };
  const caught = eventRecords(later, [], { ...first, Projects: ["old", "byHand"] }).event; assert.equal(caught["Fundraiser Name"], "Ice Night 2027"); assert.deepEqual(caught.Projects, ["byHand", "new"]);
  assert.ok(!("Fundraiser Name" in eventRecords(later, [], { ...first, "Fundraiser Name": "Our own name" }).event));
  assert.equal(eventRecords({ ...before, ticketTarget: null }, [], first).event.Goal, null); assert.ok(!("Goal" in eventRecords({ ...before, ticketTarget: null }, [], { ...first, Goal: 750 }).event), "a goal someone typed stays");
  assert.deepEqual(whatChanged(first, eventRecords(before, [], first).event), {}, "nothing to write the second time"); assert.ok(eventRecords(before, [], { [SAVED]: "not json" }).event.Status, "a damaged note doesn't stop it");
});
test("a club's total leaves out a page that was cancelled", () => {
  const payments = [paid(2)]; assert.equal(collectedBy([{ status: "ended", payments }, { status: "cancelled", payments }]), 4000); assert.equal(collectedBy([{ status: "cancelled", payments }]), 0);
});
test("the money is marked as received once every payment reaches the bank", () => {
  const settled = { ...paid(5), settledAt: new Date() }, status = (payments: unknown[], more = {}, now: Fields = {}) => eventRecords({ ...afterwards, ...more }, [part(1, { payments })], now).event["Money Status"];
  assert.equal(status([settled]), "Received"); assert.equal(status([settled, { ...paid(1), settledAt: null }]), undefined, "one is still on its way"); assert.equal(status([settled], { status: "open" }), undefined); assert.equal(status([]), undefined, "nothing was sold");
  assert.equal(status([settled], {}, { "Money Status": "Reported" }), undefined, "a person's answer stays");
  assert.equal(status([settled], {}, { "Other Money": 75 }), undefined, "cash is for a person to confirm");
  const auto = eventRecords(afterwards, [part(1, { payments: [settled] })]).event; assert.equal(status([settled], {}, { ...auto, "Other Money": 75 }), "Reported", "cash added after Bridge marked it received");
  const back = { ...auto, "Other Money": 75, ...eventRecords(afterwards, [part(1, { payments: [settled] })], { ...auto, "Other Money": 75 }).event }; assert.equal(status([settled], {}, { ...back, "Money Status": "Received" }), undefined, "once a person confirms it, it stays");
});
test("the goal stays as planned when the venue's final bill is different", () => {
  const open = { ...afterwards, status: "open" }, run = (e: typeof open, now: Fields, today: string) => eventRecords(e, [], now, new Map(), today).event, first = run(open, {}, "2027-01-08"); assert.equal(first.Goal, 1720);
  assert.equal(run({ ...open, costCents: 1100 }, first, "2027-01-20").Goal, 1520, "a new price agreed beforehand changes the plan");
  const billed = run({ ...open, costCents: 1250 }, first, "2027-01-31"); assert.equal(billed.Goal, 1720); assert.equal(run({ ...open, status: "ended", costCents: 1400 }, billed, "2027-02-03").Goal, 1720);
});
test("the clubs' Kept Online adds up to what the event kept, to the cent", () => {
  let seed = 7; const pick = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  for (let round = 0; round < 400; round++) {
    const clubs = Array.from({ length: 1 + pick(9) }, (_, i) => part(i, { status: pick(6) ? "ended" : "cancelled", unitCostCents: pick(3) ? 1000 : 1237, payments: Array.from({ length: pick(7) }, () => { const q = 1 + pick(4), gross = q * 2000 + pick(500); return { ...paid(q), grossCents: gross, feeCents: Math.round(gross * 0.029 + 30), refundedCents: pick(5) ? 0 : pick(2) ? gross : pick(900) }; }) }));
    const { event, pages } = eventRecords(afterwards, clubs), cents = (v: unknown) => Math.round(Number(v) * 100), total = (k: string) => [...pages.values()].reduce((n, p) => n + cents(p[k]), 0);
    assert.equal(total("Kept Online"), cents(event["Money Raised"]) - cents(event["Money Spent"])); assert.equal(total("Collected Online"), cents(event["Money Raised"]));
  }
  // Three clubs whose own 7% would each round up: one sponsor's share, not three.
  assert.deepEqual(keptOnline([1, 2, 3].map((n) => part(n, { unitCostCents: 0, payments: [{ ...paid(1), grossCents: 1008 }] }))).reduce((n, x) => n + x, 0), 3024 - 212);
});
test("money that's only in Airtable counts once, by Airtable's own rules", () => {
  const row = (id: string, fields: Fields) => ({ id, fields: { "Fundraiser Name": id, "Start Date": "2027-01-30", Status: "Completed", Projects: ["a"], ...fields } }), club = (id: string, fields: Fields) => ({ id, fields: { Name: id, "Linked Project": ["a"], ...fields } });
  const run = (rows: ReturnType<typeof row>[], pages: ReturnType<typeof club>[] = [], counted: Record<string, number> = {}, online: string[] = []) => airtableLines(rows, pages, new Map(Object.entries(counted)), new Set(online)), add = (...args: Parameters<typeof run>) => { const { uncosted, ...t } = addUp(run(...args)); return [t.raised, t.reported, t.kept, uncosted.length]; };
  assert.deepEqual(add([row("table", { "Money Raised": 600, "Money Status": "Received" })]), [60000, 0, 0, 1], "nothing is kept until the costs are in"); assert.deepEqual(add([row("table", { "Money Raised": 600, "Money Spent": 40, "Other Costs": 10, "Money Status": "Received" })]), [60000, 0, 55000, 0]);
  assert.deepEqual(add([row("bake", { "Money Raised": 275, "Money Status": "Reported" })]), [0, 27500, 0, 0]); assert.deepEqual(add([row("bake", { "Money Raised": 275 })]), [0, 27500, 0, 0], "blank isn't confirmed"); assert.deepEqual(run([row("off", { "Money Raised": 50, Status: "Canceled" }), row("blank", {})]), []);
  // An event Bridge runs: its online money is in the payments, so only the cash and other costs are new.
  const ours = { "Bridge Event": "skate", "Money Raised": 200, "Money Spent": 114, "Other Money": 100, "Other Costs": 25, "Team Fundraisers": ["c1"] };
  assert.deepEqual(add([row("skate", { ...ours, "Money Status": "Received" })], [club("c1", {})], { c1: 20000 }, ["c1"]), [10000, 0, 7500, 0]); assert.deepEqual(add([row("skate", ours)], [club("c1", {})], { c1: 20000 }, ["c1"]), [0, 10000, 0, 0], "costs come out of the cash, which isn't confirmed yet"); assert.deepEqual(add([row("skate", { ...ours, "Other Costs": 130 })], [club("c1", {})], { c1: 20000 }, ["c1"]), [0, 10000, -3000, 0], "only what the cash can't cover comes off the rest");
  // Clubs linked to a row with one project: the row's total counts, less what Bridge already has for them.
  assert.deepEqual(add([row("drive", { "Money Raised": 100, "Money Spent": 0, "Money Status": "Received", "Team Fundraisers": ["c1"] })], [club("c1", { "Money Collected": 40 })], { c1: 4000 }), [6000, 0, 6000, 0]);
  // With two projects each club counts toward its own, and only what's left over belongs to neither.
  const two = { Projects: ["a", "b"], "Money Raised": 119.45, "Money Spent": 0, "Money Status": "Reported", "Team Fundraisers": ["c1", "c2"] }, pair = [club("c1", { "Money Collected": 70, "Money Spent": 0 }), club("c2", { "Money Collected": 49.45, "Money Spent": 0, "Linked Project": ["b"] })];
  assert.deepEqual(run([row("challenge", two)], pair, { c1: 7000, c2: 4945 }), [], "the clubs' reports already cover it"); assert.deepEqual(run([row("challenge", two)], pair).map((l) => [l.projectId, l.cents]), [["a", 7000], ["b", 4945]]);
  assert.deepEqual(run([row("challenge", { ...two, "Money Raised": 150 })], pair, { c1: 7000, c2: 4945 }).map((l) => [l.projectId, l.cents]), [[null, 3055]]);
});
test("an unknown cost is never shown as $0", () => {
  const show = (c: number) => `$${c / 100}`; assert.equal(keptText(0, 27500, show), "Costs needed"); assert.equal(keptText(0, 0, show), "$0"); assert.equal(keptText(500, 27500, show), "$5");
  const line = (fields: Fields) => addUp(airtableLines([{ id: "r", fields: { Status: "Completed", Projects: ["a"], "Money Raised": 275, ...fields } }], [], new Map(), new Set())).reportedUncosted.length;
  assert.equal(line({}), 1); assert.equal(line({ "Money Spent": 0 }), 0, "a typed 0 is known"); assert.equal(line({ "Money Status": "Received" }), 0);
  const total = (fields: Fields) => withoutTotal([{ id: "r", fields: { "Fundraiser Name": "Bake sale", Status: "Completed", ...fields } }]); assert.deepEqual(total({}), ["Bake sale"]); for (const known of [{ "Money Raised": 0 }, { "Bridge Event": "skate" }, { Status: "Active" }, { "Team Fundraisers": ["c1"] }]) assert.deepEqual(total(known), []);
});
test("a donation counts once, and one for no project isn't lost", () => {
  const pages = new Map([["c1", { id: "c1", fields: { "Linked Project": ["b"] } }], ["c2", { id: "c2", fields: {} }]]), to = (fields: Fields) => giftProject({ id: "d", fields }, pages, new Set(["a", "b"]));
  assert.equal(to({ "Linked Project": ["a"] }), "a"); assert.equal(to({ "Linked Team Project": ["c1"] }), "b"); assert.equal(to({ "Linked Project": ["a"], "Linked Team Project": ["c1"] }), "a", "never both"); for (const none of [{}, { "Linked Project": ["gone"] }, { "Linked Team Project": ["c2"] }]) assert.equal(to(none), null);
});
test("what Airtable's totals are missing is worked out for each project", () => {
  const page = (id: string, fields: Fields = {}) => ({ id, fields: { "Linked Project": ["a"], ...fields } }), run = (...args: Parameters<typeof onlyInBridge>) => [...onlyInBridge(...args)];
  assert.deepEqual(run([], [page("c1")], new Map([["c1", 30000]]), new Set()), [["a", 30000]], "a report nobody entered"); assert.deepEqual(run([], [page("c1", { "Money Collected": 300 })], new Map([["c1", 30000]]), new Set()), []);
  assert.deepEqual(run([], [page("c1")], new Map([["c1", 30000]]), new Set(["c1"])), [], "Bridge keeps its own pages up to date"); assert.deepEqual(run([], [], new Map(), new Set(), [{ projectId: "b", cents: 500 }]), [["b", 500]], "a club with no record");
  const row = (fields: Fields) => [{ id: "r", fields: { Projects: ["a"], "Team Fundraisers": ["c1"], "Money Raised": 250, ...fields } }]; assert.deepEqual(run(row({}), [page("c1")], new Map([["c1", 30000]]), new Set()), [["a", 5000]]); assert.deepEqual(run(row({ "Money Raised": 400 }), [page("c1")], new Map([["c1", 30000]]), new Set()), []); assert.deepEqual(run(row({ Status: "Canceled" }), [page("c1")], new Map([["c1", 30000]]), new Set()), [["a", 30000]]);
});
test("staff are told when Airtable missed a change, and not about ordinary sales", () => {
  const open = { ...afterwards, status: "open", location: "Main Rink" }, clubs = [part(1)], row = eventRecords(open, clubs).event, late = (e: typeof open, cents = 10000, teams = ["team1"], now: Fields = row) => isBehind(e, teams, cents, now);
  assert.ok(!late(open)); assert.ok(!late(open, 99900), "sales reach Airtable once a day"); assert.ok(late({ ...open, status: "ended" })); assert.ok(late({ ...open, location: "North Rink" })); assert.ok(late({ ...open, title: "Ice Night" })); assert.ok(late(open, 10000, ["team1", "team2"])); assert.ok(!late(open, 10000, ["team1"], { ...row, "Fundraiser Name": "Our own name" }));
  const ended = { ...open, status: "ended" }, done = eventRecords(ended, clubs).event; assert.ok(!late(ended, 10000, ["team1"], done)); assert.ok(late(ended, 8000, ["team1"], done), "a refund after it ended");
});
test("a head count someone typed stays until the door list passes it", () => {
  const run = (came: number, now: Fields, page: Fields = {}) => { const { event, pages } = eventRecords(afterwards, [part(1, { came })], now, new Map([["page1", page]])); return { now: { ...now, ...event }, page: { ...page, ...pages.get("page1") } }; };
  const typed = run(1, { "People Who Came": 45 }); assert.equal(typed.now["People Who Came"], 45); assert.equal(run(1, typed.now, typed.page).now["People Who Came"], 45, "the next day too"); assert.equal(run(50, typed.now, typed.page).now["People Who Came"], 50);
  const club = run(1, {}, { "People Who Came": 30 }); assert.equal(club.page["People Who Came"], 30); assert.equal(club.now["People Who Came"], 30, "the event uses the club's own count");
  const five = run(5, {}), four = run(4, five.now, five.page); assert.equal(four.now["People Who Came"], 4, "a check-in undone comes off"); assert.equal(four.page["People Who Came"], 4); assert.equal(run(0, four.now, four.page).now["People Who Came"], null);
  assert.ok(!("People Who Came" in eventRecords(afterwards, [part(1, { came: 0 })]).event), "nobody checked in doesn't mean nobody came");
});
test("clubs can't oversell the rink between them", () => {
  assert.equal(clubSpots(skate, 5), 1); assert.equal(clubSpots(skate, 6), 0); assert.equal(clubSpots({ ...skate, capacity: null }, 50), null);
  const e = { ...skate, status: "open" };
  assert.equal(joinState(e, 5, "2027-01-15"), "open"); assert.equal(joinState(e, 6, "2027-01-10"), "full"); assert.equal(joinState(e, 0, "2027-01-16"), "late"); assert.equal(joinState({ ...e, status: "cancelled" }, 0, "2027-01-10"), "over"); assert.equal(joinState({ ...e, status: "draft" }, 0, "2027-01-10"), "draft");
});
test("an event can't open until it's ready", () => {
  assert.deepEqual(eventProblems(skate, "2026-12-30"), []);
  const bad = (more: Partial<EventFacts>, text: RegExp) => assert.match(eventProblems({ ...skate, ...more }, "2026-12-30").join(" "), text);
  bad({ startTime: null }, /start time/); bad({ location: "" }, /location/); bad({ projectIds: [] }, /project/); bad({ costCents: 1900 }, /wouldn't raise/); bad({ ticketTarget: 300 }, /total ticket goal is higher/); bad({ ticketsPerClub: 20 }, /at least as high/); bad({ joinBy: "2027-01-27" }, /registration deadline/); bad({ minTickets: 100, decideBy: null }, /both/); bad({ minTickets: 300 }, /venue's capacity/);
  assert.deepEqual(startingDates("2027-01-30"), { joinBy: "2027-01-19", advisorBy: "2027-01-23", decideBy: "2027-01-26", depositDue: "2027-01-27" });
  bad({ joinBy: "2027-01-20" }, /before registration closes/); bad({ joinBy: "2027-01-24", advisorBy: "2027-01-24" }, /after the deposit/); bad({ decideBy: "2027-01-24" }, /decision date must be before the deposit/); bad({ depositDue: "2027-01-28" }, /deposit deadline/); bad({ advisorBy: "" }, /advisor details/);
  assert.deepEqual(eventProblems({ ...skate, depositDue: null, joinBy: "2027-01-24", advisorBy: "2027-01-24" }, "2026-12-30"), [], "the deposit day is optional");
});
test("the go or no-go line says how far off you are", () => {
  assert.equal(goNoGo(skate, 62, "2027-01-20")!.line, "38 more tickets by Friday, January 22 to go ahead."); assert.match(goNoGo(skate, 99, "2027-01-22")!.line, /Decide today\. You're 1 ticket short/); assert.equal(goNoGo(skate, 100, "2027-01-22")!.ok, true); assert.equal(goNoGo({ minTickets: null, decideBy: null }, 5, "2027-01-20"), null);
});
test("the group chat hears about the event until it's over, and isn't asked to register once that's closed", () => {
  const next = { title: "Ice Skating Fundraiser", eventDate: "2027-01-26", joinBy: "2027-01-15", ticketGoal: 20 }, posts = (day: string, e: typeof next | null = next) => Object.fromEntries(groupPosts(null, [], day, e).map((p) => [p.day, p.text]));
  assert.match(posts("2027-01-05").Welcome, /sell 20 tickets.*register by Friday, January 15/); assert.match(posts("2027-01-15").Monday, /registration is open until/);
  assert.match(posts("2027-01-18").Monday, /Ice Skating Fundraiser is Tuesday, January 26\. If 4 officers each sell 5 tickets, your club will reach its goal of 20/); assert.doesNotMatch(posts("2027-01-08").Friday, /lab/); assert.doesNotMatch(posts("2027-01-18").Welcome + posts("2027-01-18").Monday, /regist/); assert.equal(posts("2027-01-05", null).Welcome, undefined);
});
test("only clubs that need a push show up", () => {
  const why = (f: FundraiserState, last: string | null, day: string, c = club(f)) => clubTrouble(position(c, day), f, last, day);
  assert.equal(why(page(), "2027-01-13", "2027-01-15"), null); assert.equal(why(page(), "2027-01-13", "2027-01-18"), "No sales for 5 days");
  const none = page({ payments: 0, event: { sold: 0, goal: 30, where: "" } }); assert.equal(why(none, null, "2027-01-15"), "Live for 5 days with no sales");
  assert.equal(why(page({ event: { sold: 30, goal: 30, where: "" } }), "2027-01-11", "2027-01-20"), null, "a club that reached its goal is left alone");
  const held = page({ status: "approved", publishedOn: null, advisorOkOn: null }); assert.equal(why(held, null, "2027-01-09"), null); assert.equal(why(held, null, "2027-01-11"), "Waiting on its advisor for 3 days");
});
test("clubs hear about tickets, not dollars, and where to meet the day before", () => {
  const c = club(page()); assert.match(personalMessage(c, position(c, "2027-01-15")).text, /14 of 30 tickets/);
  const [r] = due(c, "2027-01-25", new Set(), null); assert.match(r.subject, /tomorrow/); assert.match(r.body.join(" "), /14 of 30 tickets/); assert.match(r.body.join(" "), /Meet at Main Rink at 5 PM/);
});
test("a club with a new page is asked for its first five tickets, and one that has them isn't", () => {
  const on = (sold: number) => due(club(page({ event: { sold, goal: 20, where: "" } })), "2027-01-12", new Set(), null)[0].subject;
  assert.match(on(2), /first five tickets/); assert.match(on(6), /ten people/);
});
test("an event's day counts even when it's outside the project's own dates", () => {
  const days = [{ name: "February", from: "2027-02-01", to: "2027-02-26" }];
  assert.equal(commitment(club(page()), 1, days).count, 1); assert.equal(commitment(club(page({ event: undefined })), 1, days).count, 0);
});
test("the shared event is the first thing a club is asked to do", () => {
  const at = { activated: true, inOpenProject: false, openProject: true, today: "2027-01-05", event: true };
  assert.equal(nextStep({ ...at, fundraisers: [] }).key, "event"); assert.equal(nextStep({ ...at, activated: false, fundraisers: [] }).key, "event", "no setup first"); assert.equal(nextStep({ ...at, activated: false, event: false, fundraisers: [] }).key, "activate");
  assert.equal(nextStep({ ...at, fundraisers: [{ id: "f", status: "draft", eventDate: null, orderDeadline: null, unfulfilled: 0 }] }).key, "finish", "a club planning its own keeps going"); assert.equal(nextStep({ ...at, event: false, fundraisers: [] }).key, "join");
});
test("a club sees what's done and what's next", () => {
  const next = (f: FundraiserState, more = {}, day = "2027-01-15") => eventSteps(f, { highSchool: true, named: true, block: null, ...more }, day).find((s) => !s.done)?.title;
  const held = page({ status: "approved", publishedOn: null }), sold = page({ event: { sold: 30, goal: 30, where: "" } });
  assert.equal(next(held, { named: false, block: "advisor" }), "Add your advisor"); assert.equal(next(held, { block: "advisor" }), "Get advisor approval"); assert.equal(next(held, { highSchool: false, block: "school" }), "Open your page");
  assert.equal(next(page(), { highSchool: false, named: false }), "Add your group lead"); assert.equal(next(page()), "Sell 30 tickets"); assert.equal(next(sold), "Bring your group"); assert.equal(next(sold, {}, "2027-01-27"), "Share your photos"); assert.equal(next({ ...sold, photosSent: true }, {}, "2027-01-27"), undefined); assert.equal(next(page(), {}, "2027-01-27"), "Share your photos", "nobody is asked to sell once it's over");
});
test("feedback isn't photos, so the club is thanked for it and still asked", () => {
  const steps = (more: Partial<FundraiserState>) => eventSteps(page(more), { highSchool: true, named: true, block: null }, "2027-01-27"), share = (more: Partial<FundraiserState>) => steps(more).find((s) => s.title === "Share your photos")!;
  assert.equal(share({ feedbackSent: true }).done, false); assert.match(share({ feedbackSent: true }).text, /Thank you for your feedback/); assert.equal(share({ feedbackSent: true, photosSent: true }).done, true);
  const on = (day: string, sent: string[]) => due(club(page({ feedbackSent: true })), day, new Set(sent), sent.length ? "2027-01-27" : "2027-01-26");
  const [thanked] = on("2027-01-27", []); assert.equal(thanked.label, "Share your photos"); assert.match(thanked.body.join(" "), /Thank you for your feedback\. We'd love to see your photos/); assert.doesNotMatch(thanked.body.join(" "), /one thing you would change/);
  const [again] = on("2027-01-30", ["f:thanks"]); assert.match(again.subject, /photo from/); assert.doesNotMatch(again.body.join(" "), /You can also tell us/);
});
test("selling that stopped short has ended, and isn't called done", () => {
  const sell = (more: Partial<FundraiserState>, day: string) => eventSteps(page(more), { highSchool: true, named: true, block: null }, day).find((s) => /^Sell/.test(s.title))!;
  assert.equal(sell({}, "2027-01-27").side, "Ended"); assert.equal(sell({ event: { sold: 30, goal: 30, where: "" } }, "2027-01-27").side, undefined); assert.equal(sell({}, "2027-01-15").done, false);
});
test("the venue's cost can change once the day has passed, and not before", () => {
  const can = (status: string, today: string) => costOpen({ status, eventDate: "2027-01-26" }, today);
  assert.ok(!can("open", "2027-01-26")); assert.ok(can("open", "2027-01-27")); assert.ok(can("ended", "2027-01-26")); for (const s of ["draft", "cancelled"]) assert.ok(!can(s, "2027-02-01"), s);
});
test("an open event can still change after registration closes, as long as the deadline isn't moved", () => {
  const later = "2027-01-25"; assert.ok(skate.joinBy < later); assert.match(eventProblems(skate, later).join(" "), /registration deadline/); assert.deepEqual(eventProblems(skate, later, skate), []);
  assert.match(eventProblems({ ...skate, joinBy: "2027-01-02" }, later, skate).join(" "), /registration deadline/);
});
test("a record made by hand for the same event is noticed", () => {
  const e = { title: "Ice Skating Fundraiser", eventDate: "2027-01-26", projectIds: ["p1"] }, row = (more = {}) => ({ fields: { "Start Date": "2027-01-26", Projects: ["p1"], ...more } }), found = (more = {}) => !!twinOf([row(more)], e, ["t1"]);
  assert.ok(found()); assert.ok(found({ Projects: [], Clubs: ["t1"] })); assert.ok(!found({ "Bridge Event": "skate" })); assert.ok(!found({ "Start Date": "2027-01-27" })); assert.ok(!found({ Status: "Canceled" })); assert.ok(!found({ Projects: ["p2"], Clubs: ["t2"] }), "another group's event that day");
  const bare = (name: string) => found({ Projects: [], Clubs: [], "Fundraiser Name": name }); assert.ok(bare("Ice skating 2027")); assert.ok(bare("SKATING fundraiser")); const why = (name: string) => twinOf([row({ Projects: [], Clubs: [], "Fundraiser Name": name })], e, ["t1"])?.likely; assert.equal(why("Ice skating 2027"), true);
  for (const name of ["Popcorn fundraiser", "Fundraiser 2027", ""]) assert.equal(why(name), false, "any other row that day is worth a look"); assert.ok(found({ Projects: ["p2"] }), "a wrong project doesn't hide it");
  assert.equal((twinOf([row({ Projects: [], "Fundraiser Name": "Popcorn" }), row({ "Fundraiser Name": "Rink" })], e, ["t1"])?.row.fields as Fields)["Fundraiser Name"], "Rink", "the likeliest first");
});
test("a club that signed up without an advisor is followed up, and its advisor isn't blamed", () => {
  const f = page({ status: "approved", publishedOn: null, advisorOkOn: null, submittedOn: "2027-01-05", createdOn: "2027-01-05", approvedOn: "2027-01-05" }), c = { ...club(f), advisorEmail: null, advisorDecision: null, advisorDecidedOn: null };
  const p = position(c, "2027-01-10"); assert.equal(p.stage, "no-advisor"); assert.equal(p.waitingOn, "club"); assert.match(personalMessage(c, p).text, /Tuesday, January 19/);
  const on = (day: string, sent: string[] = []) => due(c, day, new Set(sent), null).map((r) => r.subject + " " + r.body.join(" "));
  assert.equal(on("2027-01-06").length, 0); for (const day of ["2027-01-08", "2027-01-14", "2027-01-17", "2027-01-19", "2027-01-20", "2027-01-22"]) { const m = on(day); assert.equal(m.length, 1, day); assert.match(m[0], /Add your advisor.*reply to this email/); }
  assert.equal(clubTrouble(p, f, null, "2027-01-10"), null); assert.match(clubTrouble(p, f, null, "2027-01-17")!, /are due Tuesday, January 19/); assert.match(clubTrouble(p, f, null, "2027-01-20")!, /were due/);
});
test("the thank-you links to the photo form, goes out the next day, and survives staff closing the event first", () => {
  const on = (more: Partial<FundraiserState>, day: string, last: string | null = "2027-01-26") => due(club(page(more)), day, new Set(), last);
  const [open] = on({}, "2027-01-27"); assert.equal(open.path, "/clubs/t/fundraisers/f/photos"); assert.equal(open.label, "Share your photos");
  const [closed] = on({ status: "ended", endedOn: "2027-01-26" }, "2027-01-27"); assert.equal(closed.key, open.key, "never both"); assert.equal(closed.path, open.path);
  assert.equal(on({ status: "ended", endedOn: "2027-01-26" }, "2027-02-10").length, 0, "not weeks later"); assert.equal(on({ status: "ended", event: undefined }, "2027-01-27").length, 0);
  const [thanked] = on({ photosSent: true }, "2027-01-27"); assert.equal(thanked.label, "View your results"); assert.doesNotMatch(thanked.body.join(" "), /love to see/);
});
test("a club that hasn't sent photos is asked once more, and then left alone", () => {
  for (const more of [{}, { status: "ended", endedOn: "2027-01-26" }]) {
    const on = (day: string, sent: string[], extra: Partial<FundraiserState> = {}) => due(club(page({ ...more, ...extra })), day, new Set(sent), "2027-01-27");
    const [again] = on("2027-01-30", ["f:thanks"]); assert.equal(again.path, "/clubs/t/fundraisers/f/photos"); assert.match(again.subject, /photo from Ice Skating Fundraiser/);
    assert.equal(on("2027-01-29", ["f:thanks"]).length, 0, "too soon"); assert.equal(on("2027-01-30", ["f:thanks"], { photosSent: true }).length, 0, "already sent"); assert.equal(on("2027-01-31", ["f:thanks", "f:photos"]).length, 0, "only once"); assert.equal(on("2027-02-10", ["f:thanks"]).length, 0, "not weeks later");
  }
});
test("photos open on the day of the event, and only for a page that went live", () => {
  const can = (status: string, day: string) => canSendPhotos({ status, eventDate: "2027-01-26" }, day);
  assert.ok(!can("published", "2027-01-25")); assert.ok(can("published", "2027-01-26")); assert.ok(can("ended", "2027-01-20")); for (const s of ["draft", "approved", "cancelled"]) assert.ok(!can(s, "2027-01-30"), s);
  assert.ok(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))); assert.ok(!isJpeg(new Uint8Array([0x89, 0x50, 0x4e]))); assert.ok(!isJpeg(new Uint8Array()));
});
test("after the event a club gets one thank-you, and closing it is up to us", () => {
  const c = club(page({ unfulfilled: 4 })), all = due(c, "2027-01-27", new Set(), null); assert.equal(all.length, 1); assert.match(all[0].subject, /^Thank you/); assert.match(all[0].body.join(" "), /14 tickets and collected \$280/);
  assert.equal(due(c, "2027-01-29", new Set([all[0].key]), "2027-01-27").length, 0); assert.equal(position(c, "2027-01-27").waitingOn, "us");
  assert.equal(nextStep({ activated: true, inOpenProject: true, openProject: true, today: "2027-01-27", fundraisers: [{ id: "f", status: "published", shared: true, eventDate: "2027-01-26", orderDeadline: null, unfulfilled: 0 }] }).key, "thanks");
});

const at = (n: number) => new Date(2027, 0, n);
const guest = (id: string, more = {}) => ({ id, firstName: id, lastName: "Test", grade: null, member: true, withMember: null, minor: false, sort: 0, formSignedAt: null, formSignedBy: null, arrivedAt: null, ...more });
const signup = (id: string, guests: ReturnType<typeof guest>[], more = {}) => ({ id, email: `${id}@example.test`, phone: null, createdAt: at(1), guests, ...more });
const payment = (id: string, signupId: string | null, quantity: number, more = {}) => ({ id, signupId, buyerName: `Buyer ${id}`, buyerEmail: null, grossCents: quantity * 2000, refundedCents: 0, lines: [{ id: `line-${id}`, itemId: "i", quantity, fulfilledAt: null }], ...more });
test("a name only counts once it's paid for", () => {
  const r = roster([signup("a", [guest("Ana")]), signup("b", [guest("Bo")])], [payment("1", "a", 1)]);
  assert.deepEqual([r.people.map((p) => p.firstName), r.unpaid.map((p) => p.firstName), heads(r)], [["Ana"], ["Bo"], 1]);
});
test("paying for fewer tickets than people covers the first ones, and more leaves tickets to name", () => {
  const two = signup("a", [guest("Second", { sort: 1 }), guest("First")]);
  const few = roster([two], [payment("1", "a", 1)]); assert.deepEqual([few.people.map((p) => p.firstName), few.unpaid.map((p) => p.firstName)], [["First"], ["Second"]]);
  const more = roster([two], [payment("1", "a", 3)]); assert.deepEqual([more.people.length, more.unnamed[0].quantity, heads(more)], [2, 1, 3]);
});
test("a payment with no form keeps its tickets, and a donation doesn't make one", () => {
  const gift = payment("2", null, 1); gift.lines[0].itemId = null as never;
  const r = roster([], [payment("1", null, 2), gift]); assert.deepEqual([r.unnamed.map((u) => [u.buyer, u.quantity]), heads(r)], [[["Buyer 1", 2]], 2]);
});
test("a refund frees the ticket without calling them unpaid", () => {
  const r = roster([signup("a", [guest("Ana")])], [payment("1", "a", 1, { refundedCents: 2000 })]); assert.deepEqual([r.people.length, r.unpaid.length, r.refunded.length], [0, 0, 1]);
});
test("filling the form in twice shows up once", () => {
  const again = roster([signup("a", [guest("Ana")]), signup("a2", [guest("Ana")], { email: "A@example.test", createdAt: at(2) })], []); assert.equal(again.unpaid.length, 1);
  const done = roster([signup("a", [guest("Ana")], { createdAt: at(3) }), signup("a2", [guest("Ana")], { email: "a@example.test", createdAt: at(2) })], [payment("1", "a2", 1)]); assert.deepEqual([done.people.length, done.unpaid.length], [1, 0]);
});
test("the copied list can't run as a formula or break its columns", () => {
  const rows = roster([signup("a", [guest("=1+1", { lastName: "Tab\tName", withMember: null })])], [payment("1", "a", 1)]).people.map((p) => ({ ...p, club: "Club" }));
  const [head, row] = sheet(rows, true, true).split("\n").map((l) => l.split("\t")); assert.equal(head.length, row.length); assert.equal(row[0], "'=1+1"); assert.equal(row[1], "Tab Name");
});
