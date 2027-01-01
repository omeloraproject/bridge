import assert from "node:assert/strict";
import test from "node:test";
import { beforeApproval, byDate, canMove, dayLabel, mayShow, permissionProblem, readDay, readPostUrl, readTime, reorder, stateOf, type Asset, type Post } from "../src/lib/marketing/domain.ts";
import { openDesign, palette, type Design } from "../src/graphics/index.ts";
import { posterColors } from "../src/lib/marketing/club-posters.ts";

const photo = (more: Partial<Asset> = {}): Asset => ({ id: "a1", kind: "photo", name: "Table", width: 1600, height: 1200, cutout: false, tone: null, source: "Riley", showsMinors: false, permission: "yes", permissionNote: "", ...more });
const design = (more: Partial<Design> = {}): Design => ({ v: 1, template: "real-photo", format: "portrait", layout: "clean", palette: "sky", background: "plain", text: { where: "Nsukka, Nigeria" }, photos: { photo: { asset: "a1" } }, ...more });
const post = (more: Partial<Post> = {}) => ({ kind: "design" as const, design: design(), coverAssetId: null, caption: "Hello", hasPreview: true, ...more });

test("scheduled is an approved post with a date", () => {
  assert.equal(stateOf({ status: "approved", plannedOn: "2027-01-23" }), "scheduled"); assert.equal(stateOf({ status: "approved", plannedOn: null }), "approved"); assert.equal(stateOf({ status: "draft", plannedOn: "2027-01-23" }), "draft");
});
test("a draft can't be published without being approved", () => {
  assert.ok(canMove("draft", "approved") && canMove("approved", "published") && canMove("approved", "draft")); assert.ok(!canMove("draft", "published") && !canMove("published", "draft") && !canMove("nope", "approved"));
});
test("a photo needs a yes, a source, and a name for anyone under 18", () => {
  assert.equal(permissionProblem(photo()), null); assert.match(permissionProblem(photo({ permission: "asking" }))!, /Check/); assert.match(permissionProblem(photo({ permission: "no" }))!, /can't use/);
  assert.match(permissionProblem(photo({ source: " " }))!, /who took/); assert.match(permissionProblem(photo({ showsMinors: true }))!, /under 18/); assert.equal(permissionProblem(photo({ showsMinors: true, permissionNote: "Their parent" })), null);
});
test("approval names everything that's missing", () => {
  assert.deepEqual(beforeApproval(post(), [photo()]), []);
  assert.equal(beforeApproval(post(), []).length, 1); assert.equal(beforeApproval(post({ caption: " " }), [photo()]).length, 1); assert.equal(beforeApproval(post({ hasPreview: false }), [photo()]).length, 1);
  assert.ok(beforeApproval(post({ design: design({ photos: {} }) }), []).length); assert.ok(beforeApproval(post({ kind: "reel", design: null, coverAssetId: "a1" }), [photo({ permission: "asking" })]).length);
});
test("taking back permission finds every post that may show the photo", () => {
  const uses = (saved: unknown, id = "a1") => mayShow({ ...openDesign(saved), coverAssetId: null }, saved, id), two = { photo: { asset: "a1" }, photo2: { asset: "a2" } };
  assert.ok(uses(design())); assert.ok(!uses(design(), "a2"));
  assert.ok(!uses(design({ template: "awareness", layout: "statement", text: { title: "Hi" } })), "a photo that doesn't show isn't used");
  for (const id of ["a1", "a2"]) assert.ok(uses(design({ template: "club-photos", layout: "snapshots", palette: "paper", text: { title: "Hi" }, photos: two }), id), "an older look");
  for (const layout of ["gone", "clean"]) assert.ok(uses(design({ layout, palette: "gone" })), "a design that can't be read");
  assert.ok(uses(design({ layout: "gone", background: "asset:b2:light" }), "b2")); assert.ok(mayShow({ design: null, coverAssetId: "a1", redrawn: false }, null, "a1")); for (const odd of [null, "x", {}, { photos: { photo: null } }]) assert.ok(!uses(odd));
});
test("a post with an older look is saved again before it's approved", () => { assert.match(beforeApproval({ ...post(), redrawn: true }, [photo()]).join(" "), /save it first/); });
test("a club's own color is one it can pick", () => {
  for (const accent of ["blue", "green", "plum", "clay", "ink", "other"]) { const { start, palettes } = posterColors(accent), ids = palettes.map((p) => p.id); assert.equal(palette(start).id, start); assert.equal(ids[0], start); assert.equal(new Set(ids).size, ids.length); }
});
test("only real days, times and Instagram links are saved", () => {
  assert.equal(readDay("2027-02-28"), "2027-02-28"); for (const bad of ["2027-02-30", "tomorrow", "", null, 5]) assert.equal(readDay(bad), null);
  assert.equal(readTime("17:05"), "17:05"); for (const bad of ["25:00", "5pm", undefined]) assert.equal(readTime(bad), null);
  assert.equal(readPostUrl("https://www.instagram.com/p/Abc/?igsh=1"), "https://www.instagram.com/p/Abc/"); assert.equal(readPostUrl("https://instagram.com/omelora/reel/Abc/"), "https://www.instagram.com/omelora/reel/Abc/");
  for (const bad of ["javascript:alert(1)", "https://instagram.com.example.test/p/a", "http://instagram.com/p/a", "https://instagram.com/someone", ""]) assert.equal(readPostUrl(bad), null);
});
test("moving a post keeps the same days", () => {
  const p = (id: string, plannedOn: string | null, status: Post["status"] = "draft", plannedTime: string | null = null) => ({ id, plannedOn, plannedTime, status });
  const posts = [p("c", "2027-02-05"), p("a", "2027-02-01", "approved", "17:00"), p("b", "2027-02-03"), p("old", "2027-01-01", "published"), p("someday", null)], moves = reorder(posts, "a", "c");
  const after = posts.map((x) => ({ ...x, ...moves.find((m) => m.id === x.id) })).filter((x) => x.plannedOn && x.status !== "published").sort(byDate);
  assert.deepEqual(after.map((x) => `${x.id} ${x.plannedOn} ${x.plannedTime}`), ["b 2027-02-01 17:00", "c 2027-02-03 null", "a 2027-02-05 null"]);
  assert.deepEqual(reorder(posts, "a", "a"), []); assert.deepEqual(reorder(posts, "a", "old"), []); assert.deepEqual(reorder(posts, "someday", "a"), []);
});
test("days read the same everywhere", () => { assert.equal(dayLabel("2027-01-23"), "Sat, Jan 23"); assert.equal(dayLabel("2027-01-23", "17:05"), "Sat, Jan 23, 5:05 pm"); assert.equal(dayLabel("2027-01-23", "00:30"), "Sat, Jan 23, 12:30 am"); });
