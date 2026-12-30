import test from "node:test";
import assert from "node:assert/strict";
import { clubSpots, clubTrouble, eventProblems, eventSteps, goNoGo, joinState, perTicket, startingDates, ticketsFor, type EventFacts } from "../src/lib/clubs/event-rules.ts";
import { costsOf, moneyFor, nextStep, ticketsSold } from "../src/lib/clubs/domain.ts";
import { due, personalMessage, position, type ClubState, type FundraiserState } from "../src/lib/clubs/follow-up.ts";
import { commitment } from "../src/lib/clubs/commit.ts";

const skate: EventFacts = {
  title: "Skate Night", description: "Skate with us. What's left after rink admission goes toward our project.", buttonText: "Get skate tickets", projectIds: ["a"], eventDate: "2027-01-26", startTime: "17:00", endTime: "19:00", location: "Main Rink", ticketName: "Admission and skates",
  priceCents: 2000, costCents: 1000, capacity: 250, ticketsPerClub: 40, ticketGoal: 30, minTickets: 100, joinBy: "2027-01-15", advisorBy: "2027-01-19", decideBy: "2027-01-22", depositDue: "2027-01-23", waiverUrl: null, cancellation: "You'll get your money back.",
};
const paid = (quantity: number, more = {}) => ({ grossCents: quantity * 2000, feeCents: 0, refundedCents: 0, settledAt: null, lines: [{ itemId: "t", quantity }], ...more });
const page = (more: Partial<FundraiserState> = {}): FundraiserState => ({ id: "f", title: "Skate Night", kind: "ticketed", status: "published", paused: false, createdOn: "2027-01-08", changesOn: null, submittedOn: "2027-01-08", approvedOn: "2027-01-08", publishedOn: "2027-01-10", endedOn: null, eventDate: "2027-01-26", orderDeadline: null, advisorOkOn: "2027-01-09", collectedCents: 28000, goalCents: 60000, payments: 9, unfulfilled: 0, event: { sold: 14, goal: 30, where: "Main Rink at 5 PM", advisorBy: "2027-01-19", named: true }, ...more });
const club = (f: FundraiserState): ClubState => ({ teamId: "t", name: "Test Club", projectEnd: "", highSchool: true, advisorEmail: "a@example.test", advisorDecision: "yes", advisorDecidedOn: "2027-01-09", advisorChecks: true, schoolOk: true, joinedOn: "2027-01-05", activatedOn: "2027-01-05", remindersOff: false, fundraisers: [f] });

test("a $20 ticket at a $10 rink raises $8.60, so a club needs 30 for $250", () => {
  assert.equal(perTicket(2000, 1000), 860); assert.equal(ticketsFor(25_000, 2000, 1000), 30); assert.equal(ticketsFor(25_000, 2000, 1900), null);
});
test("the rink's price comes off each club's own total, and refunded tickets cost nothing", () => {
  const f = { unitCostCents: 1000, costs: [{ amountCents: 500, status: "approved" }, { amountCents: 900, status: "requested" }], payments: [paid(2), paid(3), paid(1, { refundedCents: 2000 })] };
  const m = moneyFor(f.payments, costsOf(f));
  assert.equal(ticketsSold(f.payments), 5); assert.equal(m.collected, 10000); assert.equal(m.costs, 5500); assert.equal(m.net, 10000 - 700 - 5500);
  assert.equal(moneyFor(f.payments, costsOf({ ...f, unitCostCents: 0 })).costs, 500, "a club's own fundraiser is unchanged");
});
test("clubs can't oversell the rink between them", () => {
  assert.equal(clubSpots(skate, 5), 1); assert.equal(clubSpots(skate, 6), 0); assert.equal(clubSpots({ ...skate, capacity: null }, 50), null);
  const e = { ...skate, status: "open" };
  assert.equal(joinState(e, 5, "2027-01-15"), "open"); assert.equal(joinState(e, 6, "2027-01-10"), "full"); assert.equal(joinState(e, 0, "2027-01-16"), "late"); assert.equal(joinState({ ...e, status: "cancelled" }, 0, "2027-01-10"), "over"); assert.equal(joinState({ ...e, status: "draft" }, 0, "2027-01-10"), "draft");
});
test("an event can't open until it's ready", () => {
  assert.deepEqual(eventProblems(skate, "2026-12-30"), []);
  const bad = (more: Partial<EventFacts>, text: RegExp) => assert.match(eventProblems({ ...skate, ...more }, "2026-12-30").join(" "), text);
  bad({ startTime: null }, /start time/); bad({ location: "" }, /where/); bad({ projectIds: [] }, /project/); bad({ costCents: 1900 }, /raises nothing/); bad({ ticketsPerClub: 20 }, /at least as many/); bad({ joinBy: "2027-01-27" }, /last day to join/); bad({ minTickets: 100, decideBy: null }, /both/); bad({ minTickets: 300 }, /can hold/);
  assert.deepEqual(startingDates("2027-01-26"), { depositDue: "2027-01-23", advisorBy: "2027-01-19", joinBy: "2027-01-23", decideBy: "2027-01-22" });
  bad({ joinBy: "2027-01-24" }, /after the deposit/); bad({ decideBy: "2027-01-24" }, /Decide before the deposit/); bad({ depositDue: "2027-01-28" }, /deposit has to be due/); bad({ advisorBy: "" }, /Advisor details/);
  assert.deepEqual(eventProblems({ ...skate, depositDue: null, joinBy: "2027-01-24" }, "2026-12-30"), [], "the deposit day is optional");
});
test("the go or no-go line says how far off you are", () => {
  assert.equal(goNoGo(skate, 62, "2027-01-20")!.line, "38 more tickets by Friday, January 22 to go ahead."); assert.match(goNoGo(skate, 99, "2027-01-22")!.line, /Decide today\. You're 1 ticket short/); assert.equal(goNoGo(skate, 100, "2027-01-22")!.ok, true); assert.equal(goNoGo({ minTickets: null, decideBy: null }, 5, "2027-01-20"), null);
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
  assert.equal(next(held, { named: false, block: "advisor" }), "Add your advisor"); assert.equal(next(held, { block: "advisor" }), "Get your advisor's yes"); assert.equal(next(held, { highSchool: false, block: "school" }), "Open your page");
  assert.equal(next(page(), { highSchool: false, named: false }), "Tell us who's leading your group"); assert.equal(next(page()), "Sell 30 tickets"); assert.equal(next(sold), "Bring your group"); assert.equal(next(sold, {}, "2027-01-27"), "Send us a photo");
});
test("a club that signed up without an advisor is followed up, and its advisor isn't blamed", () => {
  const f = page({ status: "approved", publishedOn: null, advisorOkOn: null, submittedOn: "2027-01-05", createdOn: "2027-01-05", approvedOn: "2027-01-05" }), c = { ...club(f), advisorEmail: null, advisorDecision: null, advisorDecidedOn: null };
  const p = position(c, "2027-01-10"); assert.equal(p.stage, "no-advisor"); assert.equal(p.waitingOn, "club"); assert.match(personalMessage(c, p).text, /Tuesday, January 19/);
  const on = (day: string, sent: string[] = []) => due(c, day, new Set(sent), null).map((r) => r.subject + " " + r.body.join(" "));
  assert.equal(on("2027-01-06").length, 0); for (const day of ["2027-01-08", "2027-01-14", "2027-01-17", "2027-01-19", "2027-01-20", "2027-01-22"]) { const m = on(day); assert.equal(m.length, 1, day); assert.match(m[0], /Who's your advisor.*Reply to this email/); }
  assert.equal(clubTrouble(p, f, null, "2027-01-10"), null); assert.match(clubTrouble(p, f, null, "2027-01-17")!, /are due Tuesday, January 19/); assert.match(clubTrouble(p, f, null, "2027-01-20")!, /were due/);
});
test("after the event a club gets one thank-you, and closing it is up to us", () => {
  const c = club(page({ unfulfilled: 4 })), all = due(c, "2027-01-27", new Set(), null); assert.equal(all.length, 1); assert.match(all[0].subject, /^Thank you/); assert.match(all[0].body.join(" "), /14 tickets and collected \$280/);
  assert.equal(due(c, "2027-01-31", new Set([all[0].key]), "2027-01-27").length, 0); assert.equal(position(c, "2027-01-27").waitingOn, "us");
  assert.equal(nextStep({ activated: true, inOpenProject: true, openProject: true, today: "2027-01-27", fundraisers: [{ id: "f", status: "published", shared: true, eventDate: "2027-01-26", orderDeadline: null, unfulfilled: 0 }] }).key, "thanks");
});
