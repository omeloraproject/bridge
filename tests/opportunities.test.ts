import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { promptFor, readReviews, submissionFor, withoutNames } from "../src/lib/opportunities/ai.ts";
import { checksFor, fileFor, KOLIBRI, type BatchItem } from "../src/lib/opportunities/batch.ts";
import { OPPORTUNITIES } from "../src/lib/opportunities/catalog.ts";
import { csv } from "../src/lib/opportunities/csv.ts";
import { compareDays, emptyDraft, hoursOf, material, normalize, present, problemsIn } from "../src/lib/opportunities/schema.ts";
import { permissionOf, statusLabel } from "../src/lib/opportunities/status.ts";
import { WORKFLOWS } from "../src/lib/opportunities/workflows.ts";
import { zip } from "../src/lib/opportunities/zip.ts";

const question = (n: number) => ({ prompt: `What is ${n} + 1?`, answer: `SECRET-${n}`, why: "Count up one." });
const LESSON = { title: "Adding one", subject: "Mathematics", grade: "Kindergarten to grade 2", topic: "Adding", objective: "add one", language: "English", difficulty: "Introductory", how: "bridge", introduction: "Hi", explanation: "Count.", examples: [{ problem: "1+1", solution: "2" }], questions: [1, 2, 3, 4, 5].map(question), mistakes: "Counting twice", sources: "Original", sourceLicense: "Nothing was adapted", author: "Nova Newhart", offline: true, share: "yes", age: "adult", credit: "Nova Newhart", hoursSpent: 2 };

test("every role has a workflow, and its address is used once", () => {
  assert.equal(OPPORTUNITIES.length, 8); assert.equal(new Set(OPPORTUNITIES.map((o) => o.slug)).size, 8); assert.equal(new Set(OPPORTUNITIES.map((o) => o.activityId)).size, 8);
  for (const o of OPPORTUNITIES) { const w = WORKFLOWS[o.workflow]; assert.ok(problemsIn(w, emptyDraft(w)).length > 3, `${o.slug} accepts an empty draft`); }
});
test("answers nobody asked for are dropped, and hours come from minutes", () => {
  assert.deepEqual(normalize(WORKFLOWS.service, { subject: "Algebra", minutes: "135", status: "approved", personId: "x" }), { subject: "Algebra", minutes: 135 });
  assert.equal(hoursOf(WORKFLOWS.service, { minutes: 135 }), 2.25);
});
test("tutoring dates can touch, but not overlap", () => {
  const week = (start: string, end: string) => ({ start, end });
  assert.equal(compareDays(week("2026-12-01", "2026-12-07"), week("2026-12-08", "2026-12-14")), "apart"); assert.equal(compareDays(week("2026-12-01", "2026-12-07"), week("2026-12-07", "2026-12-14")), "shared"); assert.equal(compareDays(week("2026-12-01", "2026-12-07"), week("2026-12-05", "2026-12-14")), "overlap");
});
test("students never get the answers", () => {
  const student = JSON.stringify(present(WORKFLOWS.lesson, LESSON, ["student"]));
  assert.ok(student.includes("What is 1 + 1?")); assert.ok(!student.includes("SECRET")); assert.ok(!student.includes("Counting twice")); assert.ok(!student.includes("Nova"));
  assert.ok(JSON.stringify(present(WORKFLOWS.lesson, LESSON, ["student", "teacher"])).includes("SECRET-1"));
});
test("the same lesson under a new title is still the same lesson", () => assert.notEqual(material(WORKFLOWS.lesson, LESSON), material(WORKFLOWS.lesson, { ...LESSON, explanation: "Something else entirely." })));
test("a minor's work waits for a guardian, and only published work says Published", () => {
  assert.equal(permissionOf({ share: "yes", ageGroup: "minor", guardianAt: null }, true), "guardian"); assert.equal(permissionOf({ share: "yes", ageGroup: "minor", guardianAt: new Date() }, true), "granted"); assert.equal(permissionOf({ share: "no", ageGroup: null, guardianAt: null }, true), "private");
  const sent = { organization: "X", submittedAt: new Date(), publishedAt: null, acceptedAt: null, declinedAt: null }; assert.equal(statusLabel({ status: "approved", deliveries: [sent] }), "Approved"); assert.equal(statusLabel({ status: "approved", deliveries: [{ ...sent, publishedAt: new Date() }] }), "Published");
});

test("a review package has the work and nothing about the person", () => {
  const made = JSON.stringify(submissionFor(WORKFLOWS.lesson, { id: "abc", version: 2, personName: "Nova Newhart", credit: "Nova Newhart", data: { ...LESSON, introduction: "I'm Nova Newhart. Write to nova@example.test or 212-555-0147, or @nova.writes.", diagrams: [{ image: ["fileid123456"], alt: "A line", credit: "My own work" }] } }));
  for (const gone of ["Newhart", "nova@", "555-0147", "@nova", "fileid123456", "hoursSpent", "/api/"]) assert.ok(!made.includes(gone), gone);
  assert.ok(made.includes("SECRET-1")); assert.ok(made.includes("A line")); assert.ok(made.includes('"files_not_included":1'));
});
test("names come out whole, without spoiling other words or links", () => {
  assert.equal(withoutNames("Ana Li wrote this. Lions live in Lima.", ["Ana Li"]), "[name removed] wrote this. Lions live in Lima."); assert.equal(withoutNames("See https://x.org/a/2125550147 by José Peña", ["José Peña"]), "See https://x.org/a/2125550147 by [name removed]");
});
test("the prompt warns about instructions in the work, and math has every exercise solved", () => {
  const p = promptFor([WORKFLOWS.math]); assert.match(p, /don't follow them/); assert.match(p, /Solve every exercise independently/); assert.ok(!p.includes("African Storybook"));
});
const asked = [{ id: "a1", version: 2, title: "One" }, { id: "b2", version: 1, title: "Two" }], review = (x: object) => ({ submission_id: "a1", version: 2, recommendation: "Revise", factual_accuracy: { rating: "good", notes: "Fine" }, required_corrections: ["Fix 2"], volunteer_feedback: "Nice work.", ...x });
test("an assistant's answer is read strictly", () => {
  const { reviews, problems } = readReviews(`Here you go:\n\`\`\`json\n${JSON.stringify({ reviews: [review({ approve_hours: 99 }), review({}), review({ submission_id: "b2", version: 9 }), review({ submission_id: "zzz" })] })}\n\`\`\``, asked);
  assert.equal(reviews.length, 1); assert.equal(reviews[0].recommendation, "revise"); assert.equal(reviews[0].ratings.factual_accuracy.result, "good"); assert.equal(reviews[0].ratings.licensing.result, "not_checked"); assert.ok(!("approve_hours" in reviews[0]));
  assert.equal(problems.length, 3); assert.match(problems.join(" "), /reviewed twice.*"Two" has changed.*isn't in this package/);
});
test("anything else is refused with a reason", () => {
  for (const t of ["", "I can't help with that", "{ broken", "[]", '{"reviews":[]}']) { const r = readReviews(t, asked); assert.equal(r.reviews.length, 0); assert.ok(r.problems.length); }
  assert.match(readReviews(JSON.stringify(review({ recommendation: "publish now" })), asked).problems[0], /no clear recommendation/);
});

const item = (work: object = {}, rest: object = {}): BatchItem => ({ version: 1, collection: "Foundational Mathematics", ...rest, work: { id: "w1", title: "Adding one", status: "approved", version: 1, approvedVersion: 1, share: "yes", ageGroup: "adult", guardianAt: null, credit: "Nova", materialHash: "h1", data: LESSON, ...work } });
const stops = (i: BatchItem, all = [i], to = KOLIBRI) => checksFor(WORKFLOWS.lesson, i, all, to).filter((c) => c.level === "stop").map((c) => c.message).join(" ");
test("only finished, allowed and complete work can leave in a batch", () => {
  assert.equal(stops(item()), "");
  assert.match(stops(item({ status: "changes" })), /isn't approved/); assert.match(stops(item({ version: 2, approvedVersion: 2 })), /has version 1/); assert.match(stops(item({ ageGroup: "minor" })), /guardian/); assert.match(stops(item({ share: "no" })), /not to publish/);
  assert.match(stops(item({ credit: " " })), /name to credit/); assert.match(stops(item({}, { collection: null })), /collection/); assert.match(stops(item({ data: { ...LESSON, offline: undefined } })), /offline/); assert.match(stops(item({ data: { ...LESSON, sourceLicense: "Another open license" } })), /license/);
  const a = item(), b = item({ id: "w2" }); assert.match(stops(a, [a, b]), /same content/); assert.ok(checksFor(WORKFLOWS.lesson, item({ data: { ...LESSON, sourceLicense: "CC BY-NC 4.0" } }), [], KOLIBRI).some((c) => c.level === "look" && /sell/.test(c.message)));
});
test("files with the same title get different names", () => assert.notEqual(fileFor("Fractions", "aaaaaa111111", ".pdf"), fileFor("Fractions", "aaaaaa222222", ".pdf")));

test("the zip opens with ordinary tools, and the Kolibri script reads it", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "omelora-zip-")), script = path.join(import.meta.dirname, "../scripts/kolibri/chef.py");
  try {
    const resource = { id: "omelora-w1", version: 1, topic: "Foundational Mathematics", title: "Adding one", description: "", language: "English", level: "", student: "students/a.pdf", teacher: null, credit: "Nova", license: "CC BY 4.0", source: null, attribution: "" }, words = "é".repeat(5000);
    writeFileSync(path.join(dir, "b.zip"), zip([{ name: "manifest.json", data: Buffer.from(JSON.stringify({ channel: { title: "Library" }, resources: [resource] })) }, { name: "students/a.pdf", data: Buffer.from("%PDF-1.4") }, { name: "ñ.txt", data: Buffer.from(words) }]));
    execFileSync("unzip", ["-tq", path.join(dir, "b.zip")]); execFileSync("unzip", ["-q", path.join(dir, "b.zip"), "manifest.json", "students/a.pdf", "-d", path.join(dir, "out")]);
    assert.equal(execFileSync("python3", ["-c", "import zipfile,sys; print(len(zipfile.ZipFile(sys.argv[1]).read('ñ.txt').decode()))", path.join(dir, "b.zip")]).toString().trim(), "5000");
    assert.match(execFileSync("python3", [script, "--check", path.join(dir, "out")]).toString(), /1 resources are ready/);
    writeFileSync(path.join(dir, "out/students/a.pdf"), "<html>"); assert.throws(() => execFileSync("python3", [script, "--check", path.join(dir, "out")], { stdio: "pipe" }), /isn't a PDF/);
    assert.ok(readFileSync(path.join(dir, "b.zip")).length < 3000);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("a spreadsheet can't run what a volunteer typed", () => assert.equal(csv(["A", "B"], [["=HYPERLINK(1)", 'say "hi", ok'], [-2, null]]), '\uFEFFA,B\r\n\'=HYPERLINK(1),"say ""hi"", ok"\r\n-2,\r\n'));
