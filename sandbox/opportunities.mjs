// Click through the ongoing volunteer roles in real browsers, against a fresh sandbox:
//   node sandbox/services.mjs    node sandbox/run.mjs bridge    node sandbox/run.mjs site
//   node sandbox/opportunities.mjs [folder for screenshots]
// Everyone here is made up. Forms are filled from the workflows themselves, so a new workflow is tested without new code.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { OPPORTUNITIES } from "../src/lib/opportunities/catalog.ts";
import { visibleFields, visibleSections } from "../src/lib/opportunities/schema.ts";
import { workflow } from "../src/lib/opportunities/workflows.ts";

const BRIDGE = "http://localhost:3000", SITE = "http://localhost:3200", BOX = "http://localhost:4010";
const shots = process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch(), json = async (path) => (await fetch(BOX + path)).json();
let passed = 0; const failures = [];
const ok = (what, value) => { if (value) { passed++; console.log("  ok  ", what); } else { failures.push(what); console.log("  FAIL", what); } };
async function person(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...options }); context.setDefaultTimeout(20_000);
  await context.route(/unpkg\.com/, (route) => route.abort()); // a dev-only overlay
  const page = await context.newPage(); page.errors = []; page.on("pageerror", (e) => page.errors.push(String(e))); page.on("dialog", (d) => d.accept());
  page.shot = (name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  return page;
}
async function code(email) { for (let i = 0; i < 60; i++) { const m = (await json("/mail.json")).find((m) => m.to === email && /^\d{3}-\d{3} is your /.test(m.subject)); if (m) return m.subject.slice(0, 7); await new Promise((r) => setTimeout(r, 250)); } throw new Error(`No code for ${email}`); }
async function viewAs(page, name) { await page.goto(BOX); await page.getByRole("button", { name: new RegExp(`^${name}`) }).click(); await page.waitForURL((u) => u.origin === BRIDGE && !u.pathname.startsWith("/signin")); await page.waitForLoadState("networkidle"); }

// ── Filling in any workflow ──
const pdf = (words) => Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]>>endobj\ntrailer<</Root 1 0 R>>\n% ${words}`);
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const at = (page, path) => page.locator(`[id="f-${path}"]`);
/** Answers every required question on screen. `set` gives some of them a certain answer, by key or full path. */
async function fillIn(page, w, set = {}, tag = "") {
  const data = {};
  const walk = async (fields, d, prefix) => {
    for (let n = 0; n < 40; n++) { // Answers can open more questions, so keep going until nothing is left.
      const f = visibleFields(fields, d).find((f) => !(f.key in d)); if (!f) return;
      const path = prefix + f.key, given = set[path] ?? set[f.key], box = at(page, path);
      if (!f.required && given === undefined) { d[f.key] = undefined; continue; }
      if (f.type === "list") { const rows = Array.from({ length: f.start ?? 1 }, () => ({})); d[f.key] = rows; for (const [i, row] of rows.entries()) await walk(f.of, row, `${path}.${i}.`); continue; }
      if (f.type === "check") { await box.check(); d[f.key] = true; continue; }
      if (f.type === "files") { await box.setInputFiles({ name: `${f.key}.${f.accept === "image" ? "png" : "pdf"}`, mimeType: f.accept === "image" ? "image/png" : "application/pdf", buffer: f.accept === "image" ? png : pdf(given ?? `${path} ${tag}`) }); await page.getByRole("link", { name: new RegExp(`${f.key}\\.`) }).first().waitFor(); d[f.key] = ["x"]; continue; }
      if (f.type === "select") { const v = given ?? (typeof f.options[0] === "string" ? f.options[0] : f.options[0].value); await box.selectOption(v); d[f.key] = v; continue; }
      const v = String(given ?? (f.type === "number" ? Math.max(f.min ?? 1, 1) : f.type === "date" ? "2026-12-20" : f.type === "url" ? `https://example.org/${path}` : `${f.label} ${path} ${tag}`.slice(0, f.max ?? 300)));
      await box.fill(v); d[f.key] = v;
    }
  };
  for (let n = 0; n < 12; n++) for (const s of visibleSections(w, data)) await walk(s.fields, data, "");
}
const saved = (page) => page.getByText("All changes saved").waitFor();
const send = async (page) => { await saved(page); await page.getByRole("button", { name: /^Submit/ }).click(); await page.getByText(/has been submitted/).waitFor(); };
const SET = {
  service: { start: "2026-12-14", end: "2026-12-20", subject: "Algebra 1", sessions: 4, minutes: 135, report: "upchieve week one" },
  story: { title: "Amani and the Lost Book", share: "yes", age: "minor", credit: "Amani", hoursSpent: 1.5 },
  translation: { sourceUrl: "https://www.africanstorybook.org/reader.php?id=1", from: "English", to: "Swahili", share: "yes", age: "adult" },
  lesson: { title: "Equivalent fractions", share: "yes", age: "adult" }, math: { share: "no" },
  lab: { sim: "https://phet.colorado.edu/en/simulations/pendulum-lab", share: "yes", age: "adult" }, curation: {},
  accessibility: { "figures.0.result": "issue", "figures.0.url": "https://openstax.org/books/biology-2e/pages/1", "figures.1.url": "https://openstax.org/books/biology-2e/pages/2", "figures.2.url": "https://openstax.org/books/biology-2e/pages/3" },
};
async function join(page, role) { await page.goto(`${SITE}/activities/${role.slug}`, { waitUntil: "networkidle" }); await page.getByRole("link", { name: "Join activity" }).first().click(); await page.waitForURL(/\/start\//); await page.waitForLoadState("networkidle"); await page.getByRole("button", { name: "Join activity" }).click(); await page.waitForURL(/\/activities\/[^/]+$/); await page.getByRole("heading", { name: role.title, level: 1 }).waitFor(); return page.url(); }
const begin = async (page) => { await page.waitForLoadState("networkidle"); await page.getByRole("button", { name: /^(Use my own idea|Add tutoring hours|Start an? )/ }).click(); await page.waitForURL(/\/work\//); await page.waitForLoadState("networkidle"); return page.url().match(/work\/([^/?]+)/)[1]; };
const journey = async (name, run) => { console.log(`\n${name}`); try { await run(); } catch (e) { failures.push(`${name}: ${String(e).slice(0, 600)}`); console.log("  FAIL", name, String(e).slice(0, 900)); for (const [n, p] of [["newcomer", newcomer], ["vic", vic], ["director", reviewer]]) if (shots && p) { console.log("   ", n, p.url()); await p.shot(`failed-${n}`).catch(() => {}); } } };
const role = (slug) => OPPORTUNITIES.find((o) => o.slug === slug);

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
let newcomer, story, guardian = "", service, lesson, pdfLesson, batch;
const reviewer = await person(), second = await person(), vic = await person();
/** A person's newest code replaces the last one, so these sign-ins go one at a time. */
for (const [page, name] of [[reviewer, "Dana Director"], [second, "Tara Track"], [vic, "Vic Volunteer"]]) await viewAs(page, name);
// The story, the other roles and the website's pages don't touch each other, so they run at the same time.
await Promise.all([
  inspect("site", [["board", `${SITE}/activities`], ...OPPORTUNITIES.map((o) => [o.slug, `${SITE}/activities/${o.slug}`])]),
(async () => {
await journey("Someone new finds a role and sends in a story", async () => {
  const page = newcomer = await person();
  await page.goto(`${SITE}/activities`, { waitUntil: "networkidle" });
  for (const o of OPPORTUNITIES) ok(`${o.title} is listed`, await page.getByRole("link", { name: `View ${o.title}` }).count() === 1);
  ok("no ongoing role shows a deadline or a number of spots", !/Due Jan|spots/.test(await page.locator("main").innerText()));
  await page.getByLabel("Beginner friendly").check(); ok("the beginner filter leaves out tutoring", !(await page.getByRole("link", { name: "View Live Chat Tutor" }).count())); await page.getByRole("button", { name: "Clear search and filters" }).click();
  await page.getByLabel("Search opportunities").fill("swahili nothing"); await page.getByText("No opportunities match").waitFor(); await page.getByLabel("Search opportunities").fill("African Storybook"); ok("search finds organizations", await page.getByRole("link", { name: /^View / }).count() === 2);
  await page.goto(`${SITE}/activities/childrens-story-author`, { waitUntil: "networkidle" }); await page.getByRole("link", { name: "Join activity" }).first().click();
  await page.waitForURL(/signin/); await page.getByRole("link", { name: "Create an account" }).click(); await page.waitForURL(/register/); await page.waitForLoadState("networkidle");
  await page.getByLabel(/^First name/).fill("Nova"); await page.getByLabel(/^Last name/).fill("Newhart"); await page.getByLabel(/^Email/).fill("nova@example.test"); await page.getByText("13 to 17").click(); await page.getByLabel(/^Country/).selectOption("Kenya"); await page.shot("register");
  await page.getByRole("button", { name: "Continue" }).click(); await page.getByLabel("Six-digit code").fill(await code("nova@example.test"));
  await page.waitForURL(/start\/childrens-story-author/); ok("registering returns to the role they picked", true); await page.shot("start");
  const double = page.getByRole("button", { name: "Join activity" }); await double.click(); await page.waitForURL(/\/activities\/[^/]+$/); story = { home: page.url() };
  await page.getByText("How it works").waitFor(); await page.shot("workspace-new");
  await page.goto(`${BRIDGE}/start/childrens-story-author`); await page.waitForURL(story.home); const t = await json("/tables.json"), me = t.People.filter((p) => p.fields.Email === "nova@example.test");
  ok("one person and one sign-up were made", me.length === 1 && t["Sign Ups"].filter((c) => c.fields["Linked Person"]?.[0] === me[0].id).length === 1);
  await page.goto(`${SITE}/activities/childrens-story-author`, { waitUntil: "networkidle" }); ok("the website now says Continue in Bridge", await page.getByRole("link", { name: "Continue in Bridge" }).count() > 0);
  await page.goto(story.home); story.id = await begin(page); const w = workflow("story");
  await page.getByRole("group", { name: "Page 8" }).waitFor(); ok("a story starts with eight pages", await page.getByRole("group", { name: /^Page \d+$/ }).count() === 8);
  await page.getByRole("button", { name: "Submit" }).click(); await page.getByText(/answers still need your attention/).waitFor(); ok("an empty story can't be sent in, and the first problem has focus", await at(page, "title").evaluate((e) => e === document.activeElement)); await page.shot("editor-problems");
  await fillIn(page, w, SET.story); await at(page, "pages.0.art").setInputFiles({ name: "drawing.png", mimeType: "image/png", buffer: png }); await page.getByRole("link", { name: /drawing/ }).waitFor(); await at(page, "pages.0.artFrom").selectOption({ index: 1 }); await saved(page);
  await at(page, "pages.1.art").setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not a picture") }); await page.getByText("Please choose a PNG or JPEG image.").waitFor(); ok("a file that isn't what its name says is refused", true);
  await page.reload({ waitUntil: "networkidle" }); ok("a draft is still there after reloading", await at(page, "title").inputValue() === SET.story.title); await page.shot("editor");
  const r = await page.request.get(`${BRIDGE}/api/work/${story.id}/pdf?for=student`), bytes = await r.body(); ok("the story prints as a PDF", r.headers()["content-type"] === "application/pdf" && bytes.subarray(0, 5).toString() === "%PDF-");
  const other = await page.context().newPage(); await other.goto(page.url(), { waitUntil: "networkidle" }); await at(other, "theme").fill("Changed elsewhere"); await saved(other); await at(page, "theme").fill("An older tab"); await page.getByText("This draft is newer somewhere else").waitFor(); ok("an old tab can't overwrite a newer draft", true); await other.close(); await page.reload({ waitUntil: "networkidle" });
  await page.route("**/api/work/*", (x) => x.abort()); await at(page, "theme").fill("Typed without a connection"); await page.getByText(/Not saved yet/).waitFor(); await page.unroute("**/api/work/*"); await saved(page); ok("typing offline saves once the connection is back", true);
  await page.getByRole("button", { name: "Preview" }).click(); await page.getByRole("heading", { name: SET.story.title, level: 2 }).waitFor(); await page.getByRole("button", { name: "Keep editing" }).click();
  await send(page); await page.shot("submitted"); guardian = await page.getByText(/\/permission\//).first().innerText().catch(() => ""); ok("a minor gets a link for their parent", /\/permission\/[\w-]{20,}/.test(guardian));
  const h = (await json("/tables.json")).Hours.find((x) => x.fields["Work Reference"] === `BridgeWork:${story.id}:v1`); ok("the hours request holds the time they gave", h?.fields.Status === "Submitted" && (h.fields["Requested Hours"] ?? h.fields.Hours) === 1.5);
});

await journey("Nobody else can see it", async () => {
  const vic2 = await person({ storageState: await vic.context().storageState() }), out = await person();
  const paths = [`/api/work/${story.id}/pdf?for=student`, `/api/review-resources/export?ids=${story.id}`];
  for (const p of paths) { ok(`another volunteer gets nothing from ${p.split("?")[0].split("/").pop()}`, [403, 404].includes((await vic2.request.get(BRIDGE + p)).status())); ok(`a visitor gets nothing from ${p.split("?")[0].split("/").pop()}`, [401, 403, 404].includes((await out.request.get(BRIDGE + p, { maxRedirects: 0 })).status()) || (await out.request.get(BRIDGE + p, { maxRedirects: 0 })).status() === 307); }
  for (const [method, p, data] of [["put", "", { data: {}, saves: 0 }], ["delete", "", {}], ["post", "/submit", { data: {}, saves: 0 }], ["post", "/reopen", {}]]) ok(`another volunteer can't ${method} ${p || "the draft"}`, (await vic2.request[method](`${BRIDGE}/api/work/${story.id}${p}`, { data })).status() === 404);
  for (const p of ["/review-resources", `/review-resources/${story.id}`, "/review-resources/batches", "/review-resources/impact", "/review-resources/topics", `/review-resources/ai?ids=${story.id}`, `${new URL(story.home).pathname}/work/${story.id}`]) { await vic2.goto(BRIDGE + p); await vic2.waitForLoadState("networkidle"); ok(`another volunteer can't open ${p.replace(story.id, "…").slice(0, 50)}`, !/Amani and the Lost Book|Is this ready to share|Foundational/.test(await vic2.locator("body").innerText())); }
});

await journey("A director asks for changes, then approves", async () => {
  const page = reviewer; await page.goto(`${BRIDGE}/review-resources`); await page.getByRole("link", { name: SET.story.title }).waitFor(); await page.shot("review-list");
  await page.getByLabel("Search").first().fill("nothing like this"); await page.getByRole("button", { name: "Filter" }).click(); await page.getByText("Nothing matches these filters.").waitFor(); await page.goto(`${BRIDGE}/review-resources?role=${role("childrens-story-author").activityId}&org=African+Storybook`);
  await page.getByRole("link", { name: SET.story.title }).click(); await page.getByRole("heading", { name: "Is this ready to share?" }).waitFor(); await page.waitForLoadState("networkidle"); await page.shot("review-one");
  await page.getByRole("button", { name: "I'll review this" }).click(); await page.getByText("With Dana Director").first().waitFor();
  await page.getByLabel(/^Note for other directors/).fill("Private: check page 3 with Tara."); await page.getByRole("button", { name: "Add note" }).click(); await page.getByText("Private: check page 3").waitFor();
  await page.getByRole("button", { name: "Request changes" }).click(); await page.getByText(/Tell the volunteer what to change/).waitFor(); ok("asking for changes needs a reason", true);
  await page.getByLabel(/^Feedback for the volunteer/).fill("Please shorten the sentences on page 2."); await page.getByRole("button", { name: "Request changes" }).click(); await page.getByText(/This is back with/).waitFor();
  ok("the volunteer was emailed the feedback", (await json("/mail.json")).some((m) => m.to === "nova@example.test" && /shorten the sentences/.test(m.text)));
  const v = newcomer; await v.goto(story.home); await v.getByText("A reviewer asked for changes").waitFor(); ok("internal notes stay internal", !(await v.content()).includes("Private: check")); await v.shot("workspace-changes");
  await v.getByRole("link", { name: "Make changes" }).click(); await v.waitForURL(/work/); await v.waitForLoadState("networkidle"); ok("internal notes aren't in the editor either", !(await v.content()).includes("Private: check")); await at(v, "pages.1.text").fill("She looked. It was gone!"); await saved(v); await v.getByRole("button", { name: "Submit again" }).click(); await v.getByText(/has been submitted/).waitFor();
  ok("sending it again didn't ask for hours twice", (await json("/tables.json")).Hours.filter((x) => x.fields["Work Reference"]?.startsWith(`BridgeWork:${story.id}`)).length === 1);
  const old = await person({ storageState: await page.context().storageState() }); await page.reload({ waitUntil: "networkidle" }); await page.getByText(/changed since version 1/).waitFor(); ok("the director sees what changed", true); await old.close();
  await page.getByRole("button", { name: "Approve", exact: true }).click(); await page.getByText("Approved", { exact: true }).first().waitFor(); ok("it can't be published without the guardian", await page.getByText("We don't have permission to publish this yet.").count() > 0);
  ok("approving it left the hours alone", (await json("/tables.json")).Hours.find((x) => x.fields["Work Reference"]?.startsWith(`BridgeWork:${story.id}`)).fields.Status === "Submitted");
  await page.waitForLoadState("networkidle"); await page.getByRole("button", { name: "Approve hours" }).click(); await page.getByText("1.5 hours approved.").waitFor(); ok("hours are approved from the same page", (await json("/tables.json")).Hours.find((x) => x.fields["Work Reference"]?.startsWith(`BridgeWork:${story.id}`)).fields.Status === "Approved");
});

await journey("A parent gives permission, and the story is published", async () => {
  const parent = await person(); await parent.goto(guardian); await parent.getByText(SET.story.title).first().waitFor(); ok("the parent can read the whole story, with no account", /She looked. It was gone!/.test(await parent.locator("body").innerText())); await parent.shot("permission");
  await parent.waitForLoadState("networkidle"); await parent.getByLabel(/^Your full name/).fill("Pat Newhart"); await parent.getByText(/parent or legal guardian/).click(); await parent.getByRole("button", { name: "Give permission" }).click(); await parent.getByText(/thank you/i).first().waitFor();
  const page = reviewer; await page.reload({ waitUntil: "networkidle" }); await page.getByLabel("What happened").selectOption("published"); await page.getByLabel(/^Public link/).fill("https://www.africanstorybook.org/reader.php?id=99"); await page.getByRole("button", { name: "Save", exact: true }).click(); await page.getByText("Published", { exact: true }).first().waitFor();
  await newcomer.goto(story.home); await newcomer.getByText("Published", { exact: true }).first().waitFor(); ok("the volunteer sees that it's published", await newcomer.getByText("1.5 hours approved").count() > 0); await newcomer.shot("workspace-published");
  await newcomer.getByRole("link", { name: new RegExp(SET.story.title) }).click(); await newcomer.getByRole("button", { name: "Make changes" }).click(); await newcomer.getByRole("button", { name: "Submit again" }).waitFor(); await page.reload(); await page.getByText("Changes requested", { exact: true }).first().waitFor(); ok("reopening it takes the approval away", await page.getByText("Only approved work can be shared.").count() + await page.getByText(/This is back with/).count() > 0);
});

})(), (async () => {
await journey("Tutoring hours, more than once", async () => {
  service = await join(vic, role("live-chat-tutor")); const w = workflow("service"); await begin(vic); await fillIn(vic, w, SET.service); await vic.getByText("2.25 hours").waitFor(); ok("135 minutes is 2.25 hours", true); await vic.shot("tutoring"); await send(vic);
  const h = () => json("/tables.json").then((t) => t.Hours.filter((x) => x.fields["Work Reference"]?.startsWith("BridgeWork:") && x.fields["Linked Activity"][0] === role("live-chat-tutor").activityId)); ok("the report is on the hours record", (await h())[0].fields.Proof?.length === 1 && (await h())[0].fields.Hours === 2.25);
  const again = async (set) => { await vic.goto(service); await begin(vic); await fillIn(vic, w, { ...SET.service, ...set }); await saved(vic); await vic.getByRole("button", { name: "Submit", exact: true }).click(); };
  await again({ start: "2026-12-16", end: "2026-12-22", report: "another" }); await vic.getByText(/already recorded/).first().waitFor(); ok("days that overlap are refused", true);
  await at(vic, "start").fill("2026-12-21"); await at(vic, "end").fill("2026-12-27"); await send(vic); ok("the next week goes through", (await h()).length === 2);
  await again({ start: "2026-12-28", end: "2026-12-31" }); await vic.getByText(/already sent in this report/).first().waitFor(); ok("the same report can't be used twice", (await h()).length === 2);
  const r = await second.request.post(`${BRIDGE}/api/hours/review`, { data: { action: "approve", hoursId: (await h())[0].id } }); await vic.goto(service); ok("approving the hours finishes the record", r.ok() && await vic.getByText("2.25 hours approved").count() > 0); await vic.shot("workspace-tutoring");
});
for (const slug of ["offline-learning-content-developer", "math-practice-lesson-writer", "virtual-science-lab-designer", "childrens-book-translator", "offline-education-resource-curator", "textbook-accessibility-reviewer"]) await journey(role(slug).title, async () => {
  const o = role(slug), w = workflow(o.workflow), home = await join(vic, o); await begin(vic); await fillIn(vic, w, SET[o.workflow], slug); await saved(vic); await send(vic); ok(`${w.noun} sent in`, true); await vic.goto(home); ok("and another can be started", await vic.getByText(new RegExp(`Start another ${w.noun}`)).count() > 0);
});
await journey("Uploading a finished PDF, and assignments with limits", async () => {
  const o = role("offline-learning-content-developer"); await vic.goto(`${BRIDGE}/start/${o.slug}`); await vic.waitForURL(/\/activities\//); const home = vic.url(); await vic.waitForLoadState("networkidle");
  const pick = vic.getByRole("button", { name: /^Choose / }), before = await pick.count(); ok("assignments are listed", before >= 5); await pick.first().click(); await vic.waitForURL(/\/work\//); await vic.waitForLoadState("networkidle"); await fillIn(vic, workflow("lesson"), { ...SET.lesson, title: "Uploaded lesson", how: "upload", count: 6 }, "upload"); await send(vic); ok("a PDF lesson goes through", true);
  await vic.goto(home); await vic.waitForLoadState("networkidle"); ok("a taken assignment leaves the list", await pick.count() === before - 1);
});
await journey("Announcements", async () => {
  const page = second; await page.goto(`${BRIDGE}/review-activities?status=Active`); await page.getByText("Live Chat Tutor").first().click(); await page.getByRole("button", { name: "Copy announcement" }).click(); const text = await page.locator("#discord-post").inputValue(); await page.shot("announcement");
  ok("links to the public page, with no deadline or old form", text.includes("/activities/live-chat-tutor") && !/Deadline|fillout|CLAIM_FORM/i.test(text) && text.length < 2000);
});

})()]);

await journey("AI suggestions never decide anything", async () => {
  const page = reviewer; page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${BRIDGE}/review-resources`, { waitUntil: "networkidle" }); for (const t of [SET.lesson.title, "Uploaded lesson"]) await page.getByLabel(`Select ${t}`).first().check();
  await page.getByRole("button", { name: "Prepare AI review" }).click(); await page.getByText("1. Give the assistant the work").waitFor(); await page.waitForLoadState("networkidle"); ok("a PDF the assistant can't see is pointed out", await page.getByText(/Uploaded lesson was sent in as a PDF/).count() === 1);
  await page.getByRole("button", { name: "Copy instructions" }).click(); await page.getByText("Instructions copied").waitFor();
  const href = await page.getByRole("link", { name: "Download package" }).getAttribute("href"), raw = await (await page.request.get(BRIDGE + href)).text(), made = JSON.parse(raw).submissions; ok("the package has both, and no names, emails or file links", made.length === 2 && !/Volunteer\b.*Vic|Vic Volunteer|example\.test|\/api\//.test(raw)); ok("volunteers can't download it", (await vic.request.get(BRIDGE + href)).status() === 404);
  const one = made.find((m) => JSON.stringify(m).includes(SET.lesson.title)); lesson = one.submission_id; pdfLesson = made.find((m) => m !== one).submission_id;
  await page.getByLabel("The assistant's answer").fill("Sorry, I can't do that."); await page.getByText(/couldn't read that as JSON/).waitFor(); ok("an answer that isn't JSON is explained", true);
  await page.getByLabel("The assistant's answer").fill(JSON.stringify({ reviews: [{ submission_id: lesson, version: one.version, recommendation: "approve", factual_accuracy: { rating: "good", notes: "All five answers match." }, required_corrections: [], suggested_improvements: ["Add a picture."], volunteer_feedback: "Your worked example is very clear." }] })); await page.getByText("3. Check it, then save").waitFor(); await page.shot("ai-review");
  await page.getByRole("button", { name: "Save suggestions" }).click(); await page.getByText(/Nothing has been decided/).waitFor(); await page.goto(`${BRIDGE}/review-resources/${lesson}`, { waitUntil: "networkidle" });
  ok("saving a suggestion to approve approves nothing", await page.getByText("Submitted", { exact: true }).count() > 0 && await page.getByText("AI suggestion: Approve").count() === 1); ok("its feedback is there to edit", await page.getByLabel(/^Feedback for the volunteer/).inputValue() === "Your worked example is very clear.");
  const home = await vic.request.get(`${BRIDGE}/dashboard`); ok("the volunteer never sees it", home.ok() && !(await home.text()).includes("worked example is very clear"));
});
await journey("A batch goes to Kolibri", async () => {
  const page = reviewer, approve = async (id) => { await page.goto(`${BRIDGE}/review-resources/${id}`, { waitUntil: "networkidle" }); await page.getByRole("button", { name: "Approve", exact: true }).click(); await page.getByText("Approved", { exact: true }).first().waitFor(); };
  await approve(lesson); await page.goto(`${BRIDGE}/review-resources?show=all`, { waitUntil: "networkidle" }); for (const t of [SET.lesson.title, "Uploaded lesson"]) await page.getByLabel(`Select ${t}`).first().check();
  await page.getByRole("button", { name: "Add to a batch" }).click(); await page.getByLabel(/^Name/).fill("First library batch"); await page.getByRole("button", { name: "Start batch" }).click(); await page.waitForURL(/batches\/c/); const url = page.url(), id = url.split("/").pop();
  await page.getByText("1 of 2 needs fixing").waitFor(); ok("unapproved work holds the batch back", await page.getByText("It isn't approved.").count() === 1 && !(await page.getByRole("button", { name: "Download package" }).count())); await page.shot("batch-fix"); ok("and the server refuses it too", (await page.request.post(`${BRIDGE}/api/review-resources/batches/${id}`)).status() >= 400); ok("volunteers can't download a batch", (await vic.request.post(`${BRIDGE}/api/review-resources/batches/${id}`)).status() === 404);
  await approve(pdfLesson); await page.goto(url, { waitUntil: "networkidle" }); await page.getByText("Everything passed our checks.").waitFor(); const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download package" }).click()]);
  const dir = mkdtempSync(`${tmpdir()}/omelora-batch-`); await file.saveAs(`${dir}/b.zip`); execFileSync("unzip", ["-q", `${dir}/b.zip`, "-d", `${dir}/out`]); const list = execFileSync("find", [`${dir}/out`, "-type", "f"]).toString(), csv = readFileSync(`${dir}/out/manifest.csv`, "utf8");
  ok("students and teachers get separate files", (list.match(/students\/.*\.pdf/g) ?? []).length === 2 && (list.match(/teachers\/.*-teacher\.pdf/g) ?? []).length === 2); ok("the manifest names the credit, not the account", csv.includes("Stable ID") && !/Vic Volunteer|example\.test/.test(csv)); ok("the Kolibri script accepts the package", /2 resources are ready/.test(execFileSync("python3", [new URL("../scripts/kolibri/chef.py", import.meta.url).pathname, "--check", `${dir}/out`]).toString())); rmSync(dir, { recursive: true });
  const step = async (name, done) => { await page.getByLabel("What happened").selectOption({ label: name }); await page.getByRole("button", { name: "Save", exact: true }).last().click(); await done(); };
  await page.getByText("Where it stands").waitFor(); await step("Channel published", () => page.getByText('Record "Uploaded to Kolibri Studio" first.').waitFor()); ok("steps can't be skipped", true);
  await step("Uploaded to Kolibri Studio", () => page.getByText("Uploaded to Kolibri Studio").locator("xpath=..").filter({ hasText: /2027|2026/ }).first().waitFor()); await vic.goto(`${BRIDGE}/dashboard`, { waitUntil: "networkidle" }); ok("uploaded isn't called published", !(await vic.getByText("See it online").count()));
  await page.reload({ waitUntil: "networkidle" }); await page.getByLabel(/^Public link/).fill("https://studio.learningequality.org/channels/example"); await page.getByLabel(/email each volunteer/).check(); await step("Channel published", () => page.getByText("Channel published").locator("xpath=..").filter({ hasText: /2027|2026/ }).first().waitFor()); await page.shot("batch-published");
  await vic.goto(`${BRIDGE}/dashboard`, { waitUntil: "networkidle" }); await vic.getByText("See it online").first().waitFor(); ok("the volunteer's Home shows published work and totals", await vic.getByText("Lessons developed").count() === 1); await vic.shot("volunteer-home"); ok("they were emailed, because the director asked", (await json("/mail.json")).filter((m) => m.to === "volunteer@example.test" && /has been published/.test(m.subject)).length === 2);
  await page.goto(`${BRIDGE}/review-resources/impact`, { waitUntil: "networkidle" }); ok("impact counts each resource once", await page.locator("dt", { hasText: "Lessons developed" }).locator("xpath=..").innerText().then((t) => /\b2\b/.test(t)));
  await page.getByText("Add a number").click(); await page.getByLabel(/^School or organization/).fill("Riverside School"); await page.getByLabel(/^Number/).fill("25"); await page.getByLabel(/^Where it came from/).fill("Email from a teacher"); await page.getByRole("button", { name: "Add number" }).click(); await page.getByText("Riverside School").first().waitFor(); ok("usage is kept apart from what we made", await page.getByText("They counted it").count() > 0); await page.shot("impact");
  const sheet = await (await page.request.get(`${BRIDGE}/api/review-resources/export?show=approved`)).text(); ok("the list downloads as a spreadsheet", sheet.includes("Permission to publish") && sheet.includes(SET.lesson.title));
  await page.goto(`${BRIDGE}/review-resources/topics`, { waitUntil: "networkidle" }); await page.getByText("Add an assignment").first().click(); await page.getByLabel("Role").selectOption({ label: "Math Practice Lesson Writer" }); await page.getByLabel(/^Title/).fill("Reading bar charts"); await page.getByRole("button", { name: "Add assignment" }).click(); await page.getByText("Reading bar charts").waitFor(); ok("a new assignment gets the next number", await page.getByText("MATH-04").count() === 1); await page.shot("topics"); batch = url;
});

// ── Phones, accessibility and page errors ──
async function inspect(name, urls, from) { await Promise.all([[1280, 860, "desktop"], [390, 844, "phone"]].map(async ([width, height, size]) => { const page = await person({ viewport: { width, height }, isMobile: size === "phone", storageState: from ? await from.context().storageState() : undefined });
  for (const [label, url] of urls) await journey(`${name}, ${label}, ${size}`, async () => { await page.goto(url, { waitUntil: "networkidle" }); await page.addScriptTag({ content: axe }); const found = await page.evaluate(async () => { const wide = document.documentElement.scrollWidth - innerWidth, { violations } = await window.axe.run({ exclude: [["nextjs-portal"]] }, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }); return [...(wide > 0 ? [`${wide}px too wide`] : []), ...violations.map((v) => `${v.id}: ${v.nodes.filter((n) => !document.querySelector(n.target.at(-1))?.closest(".sr-org-icon, .act-avatars, .act-dot, .cbadge-label")).slice(0, 2).map((n) => n.target.join(" ")).join(" , ")}`).filter((v) => !v.endsWith(": "))]; }); ok(`fits and is accessible${found.length ? `: ${found.join("; ")}` : ""}`, !found.length); await page.shot(`look-${name}-${label}-${size}`.replace(/\W+/g, "-")); });
  ok(`no page errors (${name}, ${size})${page.errors.length ? `: ${page.errors[0]}` : ""}`, !page.errors.length); })); }
await Promise.all([
  inspect("volunteer", [["tutoring", service], ["home", `${BRIDGE}/dashboard`]], vic),
  ...(story?.id ? [inspect("author", [["workspace", story.home], ["editor", `${story.home}/work/${story.id}`]], newcomer), inspect("director", [["list", `${BRIDGE}/review-resources?show=all`], ["one", `${BRIDGE}/review-resources/${story.id}`], ["home", `${BRIDGE}/dashboard`], ["ai", `${BRIDGE}/review-resources/ai?ids=${story.id}`], ["batches", `${BRIDGE}/review-resources/batches`], ["batch", batch ?? `${BRIDGE}/review-resources/batches/new`], ["impact", `${BRIDGE}/review-resources/impact`], ["topics", `${BRIDGE}/review-resources/topics`]], reviewer)] : []),
]);
for (const [n, p] of [["newcomer", newcomer], ["volunteer", vic], ["director", reviewer]]) ok(`no page errors for the ${n}${p.errors.length ? `: ${p.errors[0]}` : ""}`, !p.errors.length);
await browser.close();
console.log(`\n${passed} passed, ${failures.length} failed`); for (const f of failures) console.log(" -", f);
process.exit(failures.length ? 1 : 0);
