import test from "node:test";
import { closing, type ClosingClub } from "../src/lib/clubs/close-out.ts";
import { planSteps, sharedSteps, upNext, type Shared } from "../src/lib/clubs/plan.ts";
import { volunteerAccountOf } from "../src/lib/linked-accounts.ts";
import assert from "node:assert/strict";
import { addDays, counts, reached, shortBy, daysBetween, directMessage, due, isStuck, needsAdvisor, position, type ClubState, type FundraiserState, type Reminder } from "../src/lib/clubs/follow-up.ts";
import { nextStep } from "../src/lib/clubs/domain.ts";
import { healthOf, moneyByDay, roundHealth } from "../src/lib/clubs/health.ts";
import { commitment, daysFor, daysText, openDays, ordersClose, roundsFor, stillNeeds, tightTiming, askingRound } from "../src/lib/clubs/commit.ts";
import { firstIdeas } from "../src/lib/clubs/catalog.ts";

const fund = (more: Partial<FundraiserState> = {}): FundraiserState => ({ id: "f", title: "Game night", kind: "ticketed", status: "draft", paused: false, createdOn: "2027-01-20", changesOn: null, submittedOn: null, approvedOn: null, publishedOn: null, endedOn: null, eventDate: "2027-02-05", orderDeadline: null, advisorOkOn: null, collectedCents: 0, goalCents: 20000, payments: 0, unfulfilled: 0, ...more });
const club = (more: Partial<ClubState> = {}): ClubState => ({ teamId: "t", name: "Test Club", projectEnd: "2027-02-28", highSchool: false, advisorEmail: null, advisorDecision: null, advisorDecidedOn: null, advisorChecks: false, schoolOk: true, joinedOn: "2027-01-18", activatedOn: "2027-01-19", remindersOff: false, fundraisers: [], ...more });
const now = (c: ClubState, day: string, sent: string[] = [], last: string | null = null) => due(c, day, new Set(sent), last);

test("a club held up by its advisor is never told to publish", () => {
  const f = fund({ status: "approved", submittedOn: "2027-01-21", approvedOn: "2027-01-22" }), hs = club({ highSchool: true, advisorEmail: "a@example.test", advisorChecks: true, fundraisers: [f] });
  assert.equal(needsAdvisor(hs, f), true); assert.equal(position(hs, "2027-01-26").stage, "with-advisor");
  for (let d = 0; d < 20; d++) for (const r of now(hs, addDays("2027-01-22", d))) assert.doesNotMatch(r.subject + r.heading, /one tap|approved\. It/);
  assert.equal(nextStep({ activated: true, inOpenProject: true, openProject: true, today: "2027-01-26", fundraisers: [{ id: "f", status: "approved", eventDate: null, orderDeadline: null, unfulfilled: 0, needs: "advisor" }] }).key, "advisor");
  assert.deepEqual(now(hs, "2027-01-23").map((r) => r.to), ["advisor"], "the advisor hears first, on day two");
});
test("online first: no school yes, no going live, and never any cash", () => {
  const c = club({ schoolOk: false, fundraisers: [fund({ status: "approved", submittedOn: "2027-01-21", approvedOn: "2027-01-22" })] });
  assert.equal(position(c, "2027-01-26").stage, "with-school");
  for (let d = 0; d < 15; d++) for (const r of now(c, addDays("2027-01-22", d))) assert.match(r.subject, /online payments/);
  assert.equal(position({ ...c, schoolOk: true }, "2027-01-26").stage, "ready");
  assert.match(now(club({ fundraisers: [fund({ status: "published", publishedOn: "2027-01-22" })] }), "2027-02-05")[0].body.join(" "), /link or QR code, but please don't accept cash/);
});
test("the final days are counted down with the right number", () => {
  const c = club({ fundraisers: [fund({ status: "published", publishedOn: "2027-01-22" })] });
  assert.match(now(c, "2027-01-29")[0].subject, /^7 days left/); assert.match(now(c, "2027-02-02")[0].subject, /^3 days left/);
  assert.match(now(c, "2027-02-04")[0].subject, /tomorrow/); assert.match(now(c, "2027-02-05")[0].subject, /^Today/); assert.match(now(c, "2027-02-06")[0].subject, /^Close/);
});
test("preorders hear what to buy, when to hand out, and who's left", () => {
  const f = (more = {}) => club({ fundraisers: [fund({ title: "Flower grams", kind: "product", status: "published", publishedOn: "2027-02-01", orderDeadline: "2027-02-09", eventDate: "2027-02-12", ...more })] });
  assert.match(now(f(), "2027-02-09")[0].subject, /close today/); assert.match(now(f(), "2027-02-10")[0].heading, /Orders are in/);
  assert.match(now(f(), "2027-02-12")[0].subject, /distribute orders/); assert.match(now(f({ unfulfilled: 2 }), "2027-02-13")[0].subject, /2 items left to fulfill/);
});
test("nobody is emailed when they said stop, or turned reminders off", () => {
  assert.equal(now(club({ remindersOff: true }), "2027-01-25").length, 0); assert.equal(now(club({ advisorDecision: "no" }), "2027-01-25").length, 0);
  assert.equal(now(club({ fundraisers: [fund({ status: "published", publishedOn: "2027-01-20", paused: true })] }), "2027-02-04").length, 0);
});
test("five people have to pay, and the page has to be closed, to count", () => {
  assert.equal(counts(fund({ status: "ended", payments: 5 })), true); assert.equal(counts(fund({ status: "ended", payments: 4 })), false); assert.equal(counts(fund({ status: "published", payments: 50 })), false);
});
test("a Team Fundraiser counts at its ticket goal, however many people bought them", () => {
  const team = (sold: number, status = "ended", payments = 1) => fund({ status, payments, event: { sold, goal: 20, where: "" } });
  assert.equal(counts(team(20)), true); assert.equal(counts(team(19, "ended", 19)), false); assert.equal(counts(team(40, "published")), false, "it's final once we close the fundraiser"); assert.equal(reached(team(20, "published")), true);
  assert.match(shortBy(team(12)), /12 of the 20 tickets/); assert.match(shortBy(fund({ payments: 2 })), /2 paid/);
});
test("the plan follows each Fundraiser's own dates", () => {
  const e: Shared = { slug: "skate", title: "Ice Skating Fundraiser", status: "open", createdOn: "2026-12-30", eventDate: "2027-01-26", joinBy: "2027-01-23", advisorBy: "2027-01-19", depositDue: "2027-01-23", clubs: 3, named: 1, sold: 40, reached: 1 };
  const at = (day: string, more: Partial<Shared> = {}) => sharedSteps([{ ...e, ...more }], day), state = (day: string, more?: Partial<Shared>) => at(day, more).map((s) => s.state);
  assert.deepEqual(state("2026-12-30"), ["now", "next", "next", "next"]); assert.deepEqual(state("2027-01-20"), ["now", "late", "now", "next"], "a club without an adult stays on the list");
  assert.deepEqual(state("2027-01-20", { named: 3 }), ["now", "done", "now", "next"]); assert.deepEqual(at("2027-01-27", { named: 1 }).map((s) => [s.title, s.state]), [["Finish Ice Skating Fundraiser", "late"]], "once it's over, only finishing it is left"); assert.equal(at("2027-01-26")[3].count, "1 of 3 clubs reached the ticket goal");
  assert.deepEqual(at("2026-12-31", { status: "draft" }).map((s) => s.title), ["Open registration for Ice Skating Fundraiser"]); assert.equal(at("2027-01-01", { status: "ended" }).length, 0);
  assert.equal(at("2027-01-22", { createdOn: "2027-01-22" }).every((s) => s.from <= s.to), true, "one made late still has dates that make sense");
});
test("something waiting on us shows first, and gets old after a day", () => {
  const p = position(club({ fundraisers: [fund({ status: "published", publishedOn: "2027-01-20" }), fund({ id: "g", status: "in_review", submittedOn: "2027-01-25" })] }), "2027-01-26");
  assert.equal(p.waitingOn, "us"); assert.equal(isStuck(p, "2027-01-26"), true); assert.equal(isStuck(p, "2027-01-25"), false);
});
test("a club that ran one on the older site shows as finished, not stuck", () => {
  const p = position(club({ older: true, activatedOn: null }), "2027-02-20"); assert.equal(p.stage, "finished"); assert.equal(isStuck(p, "2027-02-20"), false);
});
test("the first ideas are quick ones", () => { for (const s of ["college", "high-school", "other"]) assert.ok(firstIdeas(s).every((i) => i && i.weeks <= 3 && i.key !== "movie-screening")); });

const lab = { start: "2026-12-15", end: "2027-03-31" }, days = daysFor(lab);
test("being interested doesn't count: every part has to be there", () => {
  const sent = fund({ status: "in_review", submittedOn: "2027-01-21" }), count = (c: ClubState, leaders = 1) => commitment(c, leaders, days).count;
  assert.equal(count(club()), 0); assert.equal(count(club({ fundraisers: [fund()] })), 0, "a draft isn't sent"); assert.equal(count(club({ fundraisers: [sent] })), 1);
  assert.equal(count(club({ fundraisers: [sent] }), 0), 0, "nobody leads it"); assert.equal(count(club({ fundraisers: [{ ...sent, eventDate: null }] })), 0);
  for (const [day, n] of [["2027-01-31", 0], ["2027-02-01", 1], ["2027-02-26", 1], ["2027-02-27", 0], ["2027-03-01", 1], ["2027-03-26", 1], ["2027-03-27", 0]] as const) assert.equal(count(club({ fundraisers: [{ ...sent, eventDate: day }] })), n, day);
  for (const status of ["changes_requested", "cancelled"]) assert.equal(count(club({ fundraisers: [{ ...sent, status }] })), 0, status);
  for (const status of ["approved", "published", "ended"]) assert.equal(count(club({ fundraisers: [{ ...sent, status }] })), 1, status);
  assert.equal(count(club({ fundraisers: [sent, { ...sent, id: "g" }] })), 2, "a second fundraiser counts too"); assert.equal(count(club({ advisorDecision: "no", fundraisers: [sent] })), 0);
});
test("a high school isn't committed until its advisor says yes", () => {
  const sent = fund({ status: "in_review", submittedOn: "2027-01-21" }), hs = (more: Partial<ClubState>, f = sent) => commitment(club({ highSchool: true, advisorEmail: "a@example.test", advisorChecks: true, fundraisers: [f], ...more }), 1, days);
  assert.equal(hs({}).count, 0); assert.equal(stillNeeds(hs({}).steps), "advisor approval"); assert.equal(hs({ advisorDecision: "yes" }).count, 0, "this advisor checks each one");
  assert.equal(hs({ advisorDecision: "yes" }, { ...sent, advisorOkOn: "2027-01-22" }).count, 1); assert.equal(hs({ advisorDecision: "yes", advisorChecks: false }).count, 1);
});
test("a day picked at sign-up shows as picked, never as committed", () => {
  const c = commitment(club(), 1, days, { idea: "game-night", date: "2027-02-05" }); assert.equal(c.count, 0); assert.equal(c.date, "2027-02-05"); assert.equal(stillNeeds(c.steps), "a submitted page");
  assert.equal(stillNeeds(commitment(club(), 1, days).steps), "an idea, a date, and a submitted page");
});
test("the days to pick from never include the past, and later projects use their own", () => {
  const [feb, mar] = [{ name: "February", from: "2027-02-01", to: "2027-02-26" }, { name: "March", from: "2027-03-01", to: "2027-03-26" }];
  assert.deepEqual(openDays(lab, "2026-12-27"), [feb, mar]); assert.deepEqual(openDays(lab, "2027-02-10"), [{ ...feb, from: "2027-02-10" }, mar]); assert.deepEqual(openDays(lab, "2027-02-27"), [mar]); assert.deepEqual(openDays(lab, "2027-03-27"), []);
  assert.equal(daysText(days), "February 1 to 26 or March 1 to 26");
  assert.equal(daysText(daysFor({ ...lab, end: "2027-02-28" })), "February 1 to 26", "a project that ends in February has no March round");
  assert.deepEqual(daysFor({ start: "2027-09-01", end: "2027-10-15" }), [{ name: "", from: "2027-09-01", to: "2027-10-15" }]); assert.deepEqual(roundsFor({ start: "2027-09-01", end: "2027-10-15" }), []);
});
test("a rushed day is flagged early, and orders close in time to buy", () => {
  assert.match(tightTiming({ name: "Flower grams", weeks: 3 }, "2027-02-12", "2027-02-01")!, /about 3 weeks to plan, and your date is 11 days away/); assert.equal(tightTiming({ name: "Flower grams", weeks: 3 }, "2027-02-12", "2027-01-10"), null);
  assert.equal(ordersClose("2027-02-12", "2027-01-10"), "2027-02-09"); assert.equal(ordersClose("2027-02-12", "2027-02-11"), "");
});

test("a project is green, orange or red against its plan, and says why", () => {
  const rounds = roundsFor(lab), at = (day: string, more = {}) => healthOf({ status: "Active", start: lab.start, end: lab.end, goalCents: 2_000_000, raisedCents: 0, rounds, committed: 0, finished: 0, ...more }, day);
  assert.equal(at("2026-12-27").light, "early", "too early to judge");
  assert.equal(at("2027-01-20", { committed: 25 }).light, "good"); assert.equal(at("2027-01-20", { committed: 18 }).light, "watch"); assert.equal(at("2027-01-20", { committed: 5 }).light, "behind");
  assert.equal(at("2027-01-20", { committed: 5 }).reason, "5 committed. The plan is 25 by today.");
  assert.match(at("2027-02-28", { committed: 100, finished: 50, raisedCents: 500_000 }).reason, /^\$5,000 raised\. The plan is \$12,500 by today/, "the weakest number decides");
  assert.equal(at("2027-02-28", { committed: 100, finished: 50, raisedCents: 1_250_000 }).light, "good");
  assert.equal(at("2027-04-02", { raisedCents: 2_000_000 }).light, "good"); assert.match(at("2027-04-02", { raisedCents: 500_000 }).reason, /ended with \$5,000 of its \$20,000/);
  assert.equal(at("2027-02-01", { status: "Completed" }).light, "done"); assert.equal(at("2027-02-01", { status: "Completed", raisedCents: 12_000 }).light, "short"); assert.equal(at("2027-02-01", { rounds: [], goalCents: 0 }).light, "none");
  const [feb, mar] = rounds; assert.equal(roundHealth(feb, { committed: 50, finished: 0 }, "2027-02-15").light, "behind"); assert.equal(roundHealth(mar, { committed: 0, finished: 0 }, "2027-01-20").light, "early", "March hasn't started asking");
});
test("money by date adds up, refunds included", () => {
  assert.deepEqual(moneyByDay([{ date: "2027-02-03", cents: 500 }, { date: "2027-02-01", cents: 800 }, { date: "2027-02-03", cents: 700 }, { date: "2027-02-04", cents: 0 }]), [{ date: "2027-02-01", cents: 800, total: 800 }, { date: "2027-02-03", cents: 1200, total: 2000 }]);
});
test("a finished club is thanked and left alone", () => {
  const c = club({ fundraisers: [fund({ status: "ended", publishedOn: "2027-02-01", endedOn: "2027-02-06", collectedCents: 26000 })] });
  for (let d = 0; d < 40; d++) assert.deepEqual(now(c, addDays("2027-02-06", d)), []);
  assert.match(directMessage(c, position(c, "2027-02-08"), { first: "Sam", date: null, months: "February or March", welcomed: true }).text, /^Hey Sam! You raised \$260 for the project! Thank you for organizing Game night/);
  assert.match(directMessage(club({ activatedOn: null }), position(club({ activatedOn: null }), "2027-01-21"), { first: "Sam", date: null, months: "February or March", welcomed: false }).text, /What date are you considering for your February or March fundraiser\?$/);
});

/** Six hundred made-up clubs, some quick, some silent, over the whole season. The rules have to hold for every one. */
test("a whole season of clubs: no silence, no flooding, nothing twice", () => {
  let seed = 7; const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), roll = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  for (let n = 0; n < 600; n++) {
    const hs = n % 2 === 0, silent = rand() < 0.15, quietAdvisor = rand() < 0.25, kind = (["donation", "product", "ticketed"] as const)[n % 3], start = addDays("2027-01-04", roll(0, 35));
    const slowSchool = !hs && rand() < 0.3;
    const c = club({ schoolOk: !hs && !slowSchool, highSchool: hs, advisorEmail: hs ? "a@example.test" : null, advisorChecks: hs, joinedOn: start, activatedOn: null });
    const sent = new Set<string>(); let last: string | null = null, setupIn = silent ? 999 : roll(0, 9), total = 0; const log: { day: string; r: Reminder }[] = [];
    for (let day = start; day <= "2027-03-05"; day = addDays(day, 1)) {
      const mail = due(c, day, sent, last), leaders = mail.filter((r) => r.to === "leaders"), advisor = mail.filter((r) => r.to === "advisor");
      assert.ok(leaders.length <= 1 && advisor.length <= 1);
      for (const r of mail) { assert.ok(!sent.has(r.key), `sent twice: ${r.key}`); sent.add(r.key); total++; log.push({ day, r }); if (r.to === "leaders") { assert.ok(!last || r.urgent || daysBetween(last, day) >= 2); last = day; } assert.doesNotMatch(r.subject + r.body.join(), /undefined|null|NaN|—/); assert.ok(r.subject.length <= 78, r.subject); }
      const f = c.fundraisers[0], since = (d: string | null) => (d ? daysBetween(d, day) : -1);
      if (!c.activatedOn) { if (setupIn-- <= 0) c.activatedOn = day; }
      else if (!f) { if (since(c.activatedOn) >= roll(0, 8)) c.fundraisers.push(fund({ kind, createdOn: day, eventDate: addDays(day, 16), orderDeadline: kind === "product" ? addDays(day, 13) : null })); }
      else if (f.status === "draft" && since(f.createdOn) >= roll(0, 6)) { f.status = "in_review"; f.submittedOn = day; }
      else if (f.status === "in_review" && since(f.submittedOn) >= 1) { f.status = "approved"; f.approvedOn = day; }
      else if (f.status === "approved") {
        if (hs && !f.advisorOkOn && !quietAdvisor && since(f.submittedOn) >= roll(1, 5)) { c.advisorDecision = "yes"; c.schoolOk = true; c.advisorDecidedOn = day; f.advisorOkOn = day; }
        else if (slowSchool && !c.schoolOk) { if (since(f.approvedOn) >= roll(2, 9)) c.schoolOk = true; }
        else if (!needsAdvisor(c, f) && since(f.approvedOn) >= roll(0, 4)) { f.status = "published"; f.publishedOn = day; }
      } else if (f.status === "published") { if (rand() < 0.3) { f.payments++; f.collectedCents += 1500; } const end = f.eventDate ?? addDays(f.publishedOn!, 12); if (end < day && rand() < 0.4) { f.status = "ended"; f.endedOn = day; } }
    }
    assert.ok(total <= 22, `club ${n} got ${total} emails`);
    // A club that never moves still hears from us, then we stop.
    if (silent) assert.deepEqual(log.map((x) => x.r.key), ["setup:1", "setup:4", "setup:9"].slice(0, log.length));
    if (quietAdvisor && hs && c.fundraisers[0]?.status === "approved" && daysBetween(c.fundraisers[0].submittedOn!, "2027-03-05") > 7) { assert.ok(log.filter((x) => x.r.to === "advisor").length >= 2); assert.ok(log.some((x) => /ask-advisor/.test(x.r.key))); }
  }
});

const holiday = (more: Partial<ClosingClub> = {}): ClosingClub => ({ teamId: "t", participationId: "p", name: "Test Club", first: "Sam", idea: "Ice skating", date: "", reportedCents: 0, gotCents: 0, sent: false, arrived: false, contactedOn: null, note: { text: "", on: "" }, ...more });
test("a holiday club is asked for the one thing it still owes, from January 4", () => {
  const at = (more: Partial<ClosingClub>, day = "2027-01-04") => closing(holiday(more), day);
  assert.equal(at({}).stage, "date"); assert.match(at({}).message, /"Ice skating\."/); assert.doesNotMatch(at({ idea: "Fundraiser (type TBD)" }).message, /TBD/);
  assert.equal(at({}, "2026-12-27").on, "2027-01-04", "nobody is asked before outreach starts");
  assert.equal(at({ date: "2026-12-16" }).stage, "result"); assert.equal(at({ date: "2026-12-16" }).late, true); assert.equal(at({ date: "2026-12-16" }, "2026-12-27").late, false);
  assert.match(at({ reportedCents: 7000 }).next, /Confirm that the \$70 was sent/); assert.match(at({ reportedCents: 7000, sent: true }).next, /Confirm that the \$70 was received/);
  const some = at({ reportedCents: 34000, gotCents: 12000 }); assert.equal(some.line, "Received $120 of $340"); assert.match(some.message, /received \$120 so far.*remaining \$220/); assert.equal(some.settled, false); assert.match(at({ reportedCents: 7000, sent: true }).message, /sending it in/); assert.doesNotMatch(at({ reportedCents: 7000, sent: true }).message, /Have you had a chance/);
  for (const done of [{ reportedCents: 7000, gotCents: 7000 }, { reportedCents: 7000, arrived: true }]) { assert.equal(at(done).settled, true); assert.equal(at(done).late, false); assert.equal(at(done).next, ""); }
  assert.equal(at({ reportedCents: 7000, gotCents: 100 }).settled, false, "part of the money isn't all of it");
  assert.equal(at({ note: { text: "Call the rink", on: "2027-01-04" } }).next, "Call the rink"); assert.doesNotMatch(at({ note: { text: "Wait for the rink", on: "2026-12-05" } }).next, /rink/, "December's old notes are dropped");
  assert.equal(at({ contactedOn: "2027-01-04" }).on, "2027-01-09", "a club you messaged comes back in five days");
});
test("closing projects are orange, then red once a club is two weeks late, then done", () => {
  const h = (clubs: { total: number; settled: number; late: number }) => healthOf({ status: "Active", start: "", end: "", goalCents: 0, raisedCents: 0, rounds: [], committed: 0, finished: 0, clubs }, "2027-01-04").light;
  assert.equal(h({ total: 5, settled: 1, late: 0 }), "closing"); assert.equal(h({ total: 5, settled: 1, late: 1 }), "behind"); assert.equal(h({ total: 5, settled: 5, late: 0 }), "done"); assert.equal(h({ total: 0, settled: 0, late: 0 }), "none");
});
test("the plan: close out and February outreach on January 4, March outreach on February 1", () => {
  const plan = (day: string, committed = 0) => planSteps(roundsFor(lab).map((r) => ({ ...r, committed, finished: 0 })), [{ id: "x", name: "Holiday", total: 4, settled: 0 }], day), keys = (day: string) => upNext(plan(day), day).map((s) => s.key);
  assert.deepEqual(keys("2026-12-27"), ["close-x", "ask-February"]); assert.deepEqual(keys("2027-01-04"), ["close-x", "ask-February"]);
  assert.deepEqual(plan("2027-01-04").map((s) => [s.key, s.from, s.to]), [["close-x", "2027-01-04", "2027-01-08"], ["ask-February", "2027-01-04", "2027-01-08"], ["prep-February", "2027-01-11", "2027-01-31"], ["run-February", "2027-02-01", "2027-02-28"], ["ask-March", "2027-02-01", "2027-02-05"], ["prep-March", "2027-02-08", "2027-02-28"], ["run-March", "2027-03-01", "2027-03-31"]]);
  assert.equal(plan("2027-01-12")[0].state, "late", "holiday clubs that aren't settled stay on the list"); assert.deepEqual(keys("2027-02-03"), ["close-x", "run-February", "ask-March", "prep-March"], "with what starts in the next week");
  assert.equal(askingRound(roundsFor(lab), "2026-12-27")!.name, "February"); assert.equal(askingRound(roundsFor(lab), "2027-01-31")!.name, "February"); assert.equal(askingRound(roundsFor(lab), "2027-02-01")!.name, "March");
});
test("a Fundraiser with a date in the month settles that month's planning step, and dated work stays on Home", () => {
  const e: Shared = { slug: "skate", title: "Ice Skating Fundraiser", status: "open", createdOn: "2026-12-30", eventDate: "2027-02-16", joinBy: "2027-02-13", advisorBy: "2027-02-09", depositDue: null, clubs: 0, named: 0, sold: 0, reached: 0 };
  const plan = (day: string, eventDate: string) => planSteps(roundsFor(lab).map((r) => ({ ...r, committed: 0, finished: 0 })), [{ id: "x", name: "Holiday", total: 4, settled: 0 }], day, [{ ...e, eventDate }]), ask = (d: string) => plan("2027-01-04", d).find((s) => s.key === "ask-February")!;
  assert.equal(ask("2027-02-16").state, "done"); assert.match(ask("2027-02-16").text, /Ice Skating Fundraiser is set for Tuesday, February 16/); assert.equal(ask("2027-01-26").state, "now", "one in January doesn't settle February");
  assert.deepEqual(upNext(plan("2026-12-30", "2027-02-16"), "2026-12-30").map((s) => s.key), ["invite-skate", "close-x"], "the January 4 close-out stays beside today's step");
});
test("only the pair in the setting can switch, and only from the director's side", () => {
  const was = process.env.VIEW_AS_VOLUNTEER; process.env.VIEW_AS_VOLUNTEER = "Boss@example.test = vol@example.test, bad, c@example.test=c@example.test";
  assert.equal(volunteerAccountOf("boss@example.test"), "vol@example.test"); assert.equal(volunteerAccountOf("vol@example.test"), null); assert.equal(volunteerAccountOf("someone@example.test"), null); assert.equal(volunteerAccountOf(""), null); assert.equal(volunteerAccountOf("bad"), null); assert.equal(volunteerAccountOf("c@example.test"), null);
  process.env.VIEW_AS_VOLUNTEER = ""; assert.equal(volunteerAccountOf("boss@example.test"), null, "off unless it's set");
  if (was === undefined) delete process.env.VIEW_AS_VOLUNTEER; else process.env.VIEW_AS_VOLUNTEER = was;
});
