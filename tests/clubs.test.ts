import test from "node:test";
import assert from "node:assert/strict";
import { BUTTON_MAX, buttonFor, canMove, freeSlug, isEditable, moneyFor, nextStep, pageTitle, parseDollars, problems, projectFor, soldByItem, type Draft } from "../src/lib/clubs/domain.ts";
import { available, CATALOG, recommend } from "../src/lib/clubs/catalog.ts";
import { isAdminDirectorRole, isLeaderRole } from "../src/lib/roles.ts";

test("only director roles open director pages", () => {
  for (const role of ["Executive Director", "Track Director", "Chapter Director"]) assert.equal(isLeaderRole(role), true, role);
  for (const role of ["Volunteer", "Ambassador", "Team Leader", "Team Admin", "Chapter Member", "", null]) assert.equal(isLeaderRole(role), false, String(role));
  assert.equal(isAdminDirectorRole("Chapter Director"), false);
});

test("leaders can't approve or skip review", () => {
  assert.equal(canMove("draft", "in_review", "leader"), true);
  assert.equal(canMove("draft", "published", "leader"), false);
  assert.equal(canMove("draft", "published", "staff"), false);
  assert.equal(canMove("in_review", "approved", "leader"), false);
  assert.equal(canMove("in_review", "approved", "staff"), true);
  assert.equal(canMove("approved", "published", "leader"), true);
  assert.equal(canMove("ended", "published", "staff"), false);
  assert.equal(isEditable("approved"), false);
});

test("dollars become exact cents", () => {
  assert.equal(parseDollars("12"), 1200); assert.equal(parseDollars("$12.5"), 1250); assert.equal(parseDollars("1,200.05"), 120005); assert.equal(parseDollars("0.29"), 29);
  for (const bad of ["", "-5", "12.345", "1e3", "abc", "1,2"]) assert.equal(parseDollars(bad), null, bad);
});

const ticket: Draft = { kind: "ticketed", title: "Movie night", description: "Come watch a movie with us and help build a lab.", buttonText: "Get tickets", eventDate: "2027-02-01", startTime: "18:00", endTime: "21:00", location: "Room 4", pickup: "", orderDeadline: "", contactName: "Ana", contactEmail: "ana@example.test", cancellation: "Refunds if we cancel", goalCents: 30000, items: [{ name: "Ticket", priceCents: 1500, quantity: 60 }] };
const project = { start: "2026-12-15", end: "2027-02-28" };
const fields = (d: Partial<Draft>) => problems({ ...ticket, ...d }, project, "2027-01-05").map((p) => p.field);
test("each kind asks for its own details", () => {
  assert.deepEqual(fields({}), []);
  assert.deepEqual(fields({ eventDate: "2027-03-01" }), ["eventDate"]);
  assert.deepEqual(fields({ eventDate: "2027-01-04" }), ["eventDate"]);
  assert.deepEqual(fields({ eventDate: "2027-02-30" }), ["eventDate"]);
  assert.deepEqual(fields({ endTime: "17:00" }), ["endTime"]);
  assert.deepEqual(fields({ items: [{ name: "Ticket", priceCents: 1500, quantity: null }] }), ["items"], "events need a limit");
  assert.deepEqual(fields({ items: [{ name: "Ticket", priceCents: 1500, quantity: 5 }, { name: "ticket ", priceCents: 500, quantity: 5 }] }), ["items"], "names tell payments apart");
  assert.deepEqual(fields({ kind: "product" }).sort(), ["orderDeadline", "pickup"]);
  assert.deepEqual(fields({ kind: "product", pickup: "Table", orderDeadline: "2027-02-02" }), ["orderDeadline"]);
  assert.deepEqual(fields({ kind: "donation", items: [], eventDate: "", startTime: "", endTime: "", location: "", cancellation: "" }), ["eventDate"], "even a giving page needs a last day");
  assert.deepEqual(fields({ kind: "donation", items: [], eventDate: "2027-02-12", startTime: "", endTime: "", location: "", cancellation: "" }), []);
});

test("collected, net and settled stay separate", () => {
  const m = moneyFor([{ grossCents: 3000, feeCents: 117, refundedCents: 0, settledAt: "2027-02-01" }, { grossCents: 1500, feeCents: 74, refundedCents: 1500, settledAt: null }, { grossCents: 1500, feeCents: 74, refundedCents: 0, settledAt: null }],
    [{ amountCents: 1000, status: "approved" }, { amountCents: 9999, status: "requested" }, { amountCents: 9999, status: "declined" }]);
  assert.deepEqual(m, { gross: 6000, refunds: 1500, collected: 4500, fees: 265, sponsor: 296, costs: 1000, net: 2939, settled: 2883, pending: 1352 });
});
test("a refunded order gives its seats back", () => {
  const lines = [{ itemId: "a", quantity: 2 }];
  assert.equal(soldByItem([{ grossCents: 100, refundedCents: 0, lines }, { grossCents: 100, refundedCents: 100, lines }, { grossCents: 100, refundedCents: 50, lines }]).get("a"), 4);
});

test("new pages never take an old page's address", () => {
  assert.equal(freeSlug("Riverside Key Club", "Movie Night!", new Set()), "riverside-key-club-movie-night");
  assert.equal(freeSlug("A", "B", new Set(["a-b", "a-b-2"])), "a-b-3");
});

test("ideas respect phones, time and staff settings", () => {
  const none = { weeks: null, audience: null, phones: null, venue: null, effort: null };
  assert.equal(recommend(CATALOG, { ...none, phones: "not-allowed" }).at(-1)!.idea.key, "qr-drive");
  assert.equal(recommend(CATALOG, { ...none, weeks: 1, venue: "none" })[0].idea.key, "peer-to-peer");
  assert.equal(available([], "p", "high-school").some((i) => i.key === "billiards"), false);
  assert.equal(available([{ key: "merch", enabled: false, projectIds: [], schoolTypes: [], note: null }], "p", "college").some((i) => i.key === "merch"), false);
  assert.equal(available([{ key: "merch", enabled: true, projectIds: ["other"], schoolTypes: [], note: null }], "p", "college").some((i) => i.key === "merch"), false);
  assert.ok(CATALOG.every((i) => i.kind === "donation" || i.starter.items.length), "every sale starts with an item");
  assert.equal(new Set(CATALOG.map((i) => i.key)).size, CATALOG.length);
});

test("a club always has one next thing to do", () => {
  const base = { activated: true, inOpenProject: true, openProject: true, today: "2027-01-10", fundraisers: [] };
  const f = (status: string, more = {}) => ({ id: "f", status, eventDate: null, orderDeadline: null, unfulfilled: 0, ...more });
  assert.equal(nextStep({ ...base, activated: false }).key, "activate");
  assert.equal(nextStep({ ...base, inOpenProject: false }).key, "join");
  assert.equal(nextStep(base).key, "choose");
  assert.equal(nextStep({ ...base, fundraisers: [f("draft"), f("changes_requested")] }).key, "changes");
  assert.equal(nextStep({ ...base, fundraisers: [f("published", { eventDate: "2027-01-10" })] }).key, "share", "still sharing on the day");
  assert.equal(nextStep({ ...base, fundraisers: [f("published", { eventDate: "2027-01-09", unfulfilled: 2 })] }).key, "handout");
  assert.equal(nextStep({ ...base, fundraisers: [f("published", { eventDate: "2027-01-09" })] }).key, "close");
  assert.equal(nextStep({ ...base, fundraisers: [f("ended")] }).key, "again");
});

test("a page's title is the club, then the fundraiser", () => {
  assert.equal(pageTitle("Riverside Key Club", "Cookie box preorder"), "Riverside Key Club: Cookie box preorder");
  assert.equal(pageTitle("Riverside Key Club", "riverside key club: Cookies"), "Riverside Key Club: Cookies");
  assert.equal(pageTitle("Art", "Artisan soap sale"), "Art: Artisan soap sale");
});
test("the button says what the club is selling, and fits", () => {
  assert.equal(buttonFor({ kind: "product", buttonText: "Order cookies" }), "Order cookies");
  assert.equal(buttonFor({ kind: "product", buttonText: " " }), "Order now");
  assert.equal(buttonFor({ kind: "ticketed", buttonText: null }), "Get tickets");
  assert.deepEqual(fields({ buttonText: "Order a dozen cookies" }), ["buttonText"]);
  for (const i of CATALOG) assert.ok(i.kind === "donation" ? !i.starter.button : i.starter.button && i.starter.button.length <= BUTTON_MAX, i.key);
});

test("a new fundraiser stays in the club's own project", () => {
  const holiday = { id: "holiday" }, lab = { id: "lab" };
  assert.equal(projectFor([holiday, lab], ["lab"]), lab);
  assert.equal(projectFor([holiday, lab], ["closed", "lab", "holiday"]), lab);
  assert.equal(projectFor([holiday, lab], ["lab"], "holiday"), holiday);
  assert.equal(projectFor([holiday, lab], []), null);
  assert.equal(projectFor([lab], []), lab);
  assert.equal(projectFor([], ["lab"]), null);
});
