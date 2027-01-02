// Click through the club journeys in real browsers, against the sandbox. Start it fresh first:
//   node sandbox/services.mjs    node sandbox/run.mjs bridge    node sandbox/run.mjs fundraise
//   node sandbox/journeys.mjs [folder for screenshots]
// Each person gets their own browser session, so independent journeys run at the same time.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const BRIDGE = "http://localhost:3000", FUND = "http://localhost:3100", SITE = "http://localhost:3200", BOX = "http://localhost:4010";
const shots = process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const json = async (path) => (await fetch(BOX + path)).json();
let passed = 0; const failures = [];
const ok = (what, value) => { if (value) { passed++; console.log("  ok  ", what); } else { failures.push(what); console.log("  FAIL", what); } };

async function person(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...options });
  context.setDefaultTimeout(8_000);
  await context.route(/unpkg\.com/, (route) => route.abort()); // a dev-only overlay that would cover screenshots
  const page = await context.newPage(); page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  page.shot = (name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  return page;
}
async function code(email) { for (let i = 0; i < 40; i++) { const m = (await json("/mail.json")).find((m) => m.to === email && /^\d{3}-\d{3} is your /.test(m.subject)); if (m) return m.subject.slice(0, 7); await new Promise((r) => setTimeout(r, 250)); } throw new Error(`No code for ${email}`); }
async function enter(page, email) { await page.getByLabel("Six-digit code").waitFor(); await page.getByLabel("Six-digit code").fill(await code(email)); await page.waitForURL((u) => !/\/(signin|join)/.test(u.pathname)); }
async function signIn(page, email, next = "") { await page.goto(`${BRIDGE}/signin${next && `?callbackUrl=${encodeURIComponent(next)}`}`, { waitUntil: "networkidle" }); await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Continue" }).click(); await enter(page, email); }
/** Sign in from the sandbox's own page, with no code. One at a time, since a person's newest code replaces the last one. */
let turn = Promise.resolve();
function viewAs(page, name) { return turn = turn.catch(() => {}).then(async () => { await page.goto(BOX); await page.getByRole("button", { name: new RegExp(`^${name}`) }).click(); await page.waitForURL((u) => u.origin === BRIDGE && !u.pathname.startsWith("/signin")); await page.waitForLoadState("networkidle"); }); }
async function register(page, path, a) {
  await page.goto(BRIDGE + path, { waitUntil: "networkidle" });
  await page.getByText(a.pay ?? "Yes, our school allows it").click(); await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Your name").fill(a.name); await page.getByLabel("Your role").fill("President"); await page.getByRole("textbox", { name: "Email" }).fill(a.email); await page.getByLabel(/^School \*/).fill(a.school);
  if (a.club) await page.getByRole("combobox", { name: /^Club/ }).fill(a.club);
  if (a.place) await page.getByLabel("City and state").fill(a.place);
  await page.getByText(a.high ? "High school" : "College", { exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click(); await page.getByRole("heading", { name: "Choose your fundraiser and date" }).waitFor();
  if (a.idea) { await page.getByRole("radio", { name: new RegExp(`^${a.idea}`) }).click(); await page.getByRole("radio", { name: "February" }).check(); await page.locator('input[name="plannedDate"]').fill(DATE); } else await page.getByText("We haven't chosen a date yet").click();
  await page.getByRole("button", { name: "Continue" }).click(); await page.getByRole("heading", { name: "Join the Instagram group chat" }).waitFor();
  if (a.chat) await a.chat(page);
  await page.getByRole("button", { name: "Continue" }).click(); await enter(page, a.email);
}
async function setup(page, { phones = "Yes", people = "50 to 200", school = "Yes", high } = {}) {
  await page.waitForURL(/\/setup/); await page.waitForLoadState("networkidle");
  const pick = (legend, label) => page.getByRole("group", { name: legend }).getByText(new RegExp(`^${label}`)).click();
  if (high) { await pick("School type", "High school"); await page.getByLabel("Advisor's name").fill("Pat Moss"); await page.getByLabel("Advisor's email").fill("moss@example.test"); }
  if (high) ok("advisor approval is on unless the club says no", await page.getByRole("radio", { name: "Yes, each one" }).isChecked());
  else ok("a college isn't asked about advisor approval", !(await page.getByText("Does your advisor need to approve each fundraiser?").isVisible()));
  await pick("Can students use phones at school?", phones); await pick("How many people could your club reach?", people); await pick("Has your school approved online payments?", school);
  await page.getByText("Our club will accept all payments online.").click(); await page.getByRole("button", { name: /Save/ }).click(); await page.waitForURL(/fundraisers\/(new|[^/]+\/edit)/); await page.waitForLoadState("networkidle");
}
/** `day` is only typed when the sign-up didn't already give one. */
async function choose(page, idea) { await page.waitForLoadState("networkidle"); await page.getByRole("button", { name: new RegExp(`^${idea}`) }).click(); const day = page.locator('form input[type="date"]'); if (!(await day.count())) await page.getByRole("radio", { name: "February" }).check(); if (!(await day.inputValue())) await day.fill(DATE); await page.getByRole("button", { name: "Start with this" }).click(); await page.waitForURL(/\/edit/); await page.waitForLoadState("networkidle"); }
const home = (page) => page.url().match(/(.*\/fundraisers\/[^/]+)/)[1];
async function sendIn(page) { await page.getByRole("button", { name: "Save and continue" }).click(); await page.waitForURL((u) => !u.pathname.endsWith("/edit")); await page.getByRole("button", { name: "Submit for review" }).click(); await page.getByText("Your fundraiser is under review").waitFor(); }
/** Turned away: the "can't find" page, with nothing from the real one. Pages with a loading state have already sent a 200 by then. */
const denied = async (page, path) => { await page.goto(path); await page.getByRole("heading", { name: /We couldn't find that page/ }).waitFor(); return !/Fundraisers|To do|Riverside|Lakeside/.test(await page.locator("body").innerText()); };
const status = async (page, path) => (await page.goto(path)).status();
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
/** On a phone and a desktop: nothing runs off the side, every picture loads, and automatic accessibility checks pass. */
async function inspect(name, urls, state) {
  await Promise.all([[1280, 860, "desktop"], [390, 844, "phone"]].map(async ([width, height, size]) => {
    const page = await person({ viewport: { width, height }, isMobile: size === "phone", storageState: state });
    for (const [label, url] of urls) {
      // The dev server builds a page the first time it is opened, which can take a while.
      await page.goto(url, { waitUntil: "load", timeout: 25_000 }); await page.waitForTimeout(300); await page.addScriptTag({ content: axe });
      const found = await page.evaluate(async () => {
        const wide = document.documentElement.scrollWidth - innerWidth, out = wide > 0 ? [`${wide}px too wide`] : [];
        for (const i of document.images) if (i.complete && !i.naturalWidth) out.push(`broken picture ${i.src}`);
        // The place names and initials circles use the bright colors Omelora chose. They need 3:1 instead of 4.5:1.
        const bright = (n) => n.any.some((c) => c.data?.contrastRatio >= 3) && document.querySelector(n.target.at(-1))?.closest(".cbadge-label, .sr-org-icon, .act-avatars, .act-dot");
        const { violations: all } = await window.axe.run({ exclude: [["nextjs-portal"], ["iframe"]] }, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] });
        const violations = all.map((v) => v.id === "color-contrast" ? { ...v, nodes: v.nodes.filter((n) => !bright(n)) } : v).filter((v) => v.nodes.length);
        return out.concat(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" , ")}`));
      });
      ok(`${name}, ${label}, ${size}${found.length ? `: ${found.join("; ")}` : ""}`, !found.length); await page.shot(`look-${name}-${label}-${size}`.replace(/\W+/g, "-"));
    }
  }));
}
const finish = async () => { await browser.close(); console.log(`\n${passed} passed, ${failures.length} failed`); for (const f of failures) console.log(" -", f); process.exit(failures.length ? 1 : 0); };
/** Later steps need the earlier ones, so stop here instead of waiting on things that can't happen. */
const gate = async () => { if (failures.length) await finish(); };
const journey = async (name, work) => { try { await work(); } catch (e) { failures.push(`${name}: ${String(e.message).split("\n").slice(0, 4).join(" | ")}`); console.log("  FAIL", name, e.message.split("\n").slice(0, 6).join("\n")); } };
const DATE = "2027-02-05", BEFORE = "2027-02-03";

const jordan = await person(), riley = await person(), alex = await person(), boss = await person(), vol = await person(), phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
let ticketHome, productHome, giveHome;

console.log("Signing up");
await Promise.all([
  journey("invited club", async () => {
    await register(jordan, "/join/computer-lab?invite=InviteLakeside", { name: "Jordan Lee", email: "jordan@example.test", school: "Lakeside College" });
    await setup(jordan); ok("an invited club goes straight to setup, then ideas", true);
    await choose(jordan, "Movie screening"); ticketHome = home(jordan);
    await jordan.getByLabel("Date").fill(DATE); await jordan.getByLabel("Starts").fill("18:30"); await jordan.getByLabel("Place").fill("Hall B"); await jordan.getByLabel("How many").fill("3");
    await jordan.shot("editor"); await sendIn(jordan); ok("a ticketed fundraiser can be sent for review", true);
    ok("its public page doesn't exist yet", (await json("/campaigns.json")).length <= 1);
  }),
  journey("returning high school club", async () => {
    await signIn(riley, "riley@example.test", "/join/computer-lab"); await riley.waitForURL(/recTeamReturning1/);
    await riley.getByRole("button", { name: "Join this project" }).click(); await setup(riley, { high: true, phones: "No", school: "Approval in progress" });
    const told = (await json("/mail.json")).filter((m) => m.to === "moss@example.test"); ok("the advisor they named gets one email about it", told.length === 1 && /advisor for Riverside/.test(told[0].subject));
    const moss = await person(); await signIn(moss, "moss@example.test", "/clubs"); ok("and can sign in to look", await moss.getByText("You're viewing this club as its advisor.", { exact: false }).first().waitFor().then(() => true)); await moss.shot("named-advisor");
    ok("a returning club joins without registering again", (await json("/tables.json")).Teams.length >= 3);
    await riley.waitForLoadState("networkidle"); const ideas = await riley.locator("button.sr-row .sr-row-title").allTextContents();
    ok("no-phones school: the QR drive is last", /QR/.test(ideas.at(-1))); ok("high schools aren't offered billiards", !ideas.some((i) => /Billiards/.test(i)));
    await riley.goto(`${BRIDGE}/clubs/recTeamReturning1/fundraisers/new`); ok("the menu's Fundraise link keeps the club's own project", await riley.getByText("For Build a computer lab in Nigeria.", { exact: false }).isVisible());
    await choose(riley, "Flower or candy"); productHome = home(riley);
    ok("starting a fundraiser joins no other project", !Object.values((await json("/tables.json"))["Teams History"]).some((r) => r.fields.Team?.includes("recTeamReturning1") && r.fields.Project?.includes("recProjectHoliday")));
    { const note = riley.getByText(/^If everything sells/); ok("prices are checked against $250", /you'll collect \$1,450\. Fees and costs/.test(await note.innerText())); const amount = riley.getByLabel("How many"); const before = await amount.first().inputValue(), second = await amount.nth(1).inputValue(); await amount.first().fill("10"); await amount.nth(1).fill("5"); ok("low prices get a nudge", /you'll collect \$85\. To raise about/.test(await note.innerText())); await amount.first().fill(before); await amount.nth(1).fill(second); }
    await riley.getByLabel("Last day to order").fill(DATE); await riley.getByLabel("Pickup day").fill(BEFORE); await riley.getByRole("button", { name: "Save and continue" }).click(); await riley.waitForURL((u) => !u.pathname.endsWith("/edit"));
    ok("an order deadline after pickup is caught", await riley.getByText("The order deadline must be on or before the pickup day.").isVisible());
    await riley.getByRole("link", { name: "Complete the details" }).click(); await riley.waitForURL(/edit/); await riley.waitForLoadState("networkidle"); await riley.getByLabel("Last day to order").fill(BEFORE); await riley.getByLabel("Pickup day").fill(DATE); await sendIn(riley);
  }),
  journey("new club without an invite", async () => {
    await register(alex, "/join/computer-lab", { name: "Alex Kim", email: "alex@example.test", school: "Foothill College", club: "Foothill Rotaract", idea: "Friends and family campaign", place: "Los Altos, CA", pay: "I need to confirm", chat: async (page) => {
      ok("a computer gets a code to scan for the group chat", await page.getByAltText("Code to join the Instagram group chat").waitFor().then(() => true) && !(await page.getByRole("link", { name: "Open in Instagram" }).isVisible()));
      ok("the side list shows step 4", /Group chat/.test(await page.locator('[aria-current="step"]').innerText()));
      await page.getByRole("button", { name: "Back" }).click(); ok("going back keeps the answers", (await page.getByLabel("Your name").inputValue()) === "Alex Kim"); await page.getByRole("button", { name: "Continue" }).click();
      await page.getByText("I've joined the group chat").click(); await page.shot("group-chat");
    } });
    await alex.getByText("We're reviewing Foothill Rotaract", { exact: false }).first().waitFor(); ok("a new club waits for review and knows it", true); ok("and gets an email saying so", (await json("/mail.json")).some((m) => m.to === "alex@example.test" && /registration/.test(m.subject))); await alex.shot("waiting");
    ok("someone waiting can't open another club", await denied(alex, `${BRIDGE}/clubs/recTeamReturning1`)); ok("or staff pages", (await status(alex, `${BRIDGE}/admin/clubs`)) === 404);
    await alex.goto(`${BRIDGE}/dashboard`); ok("or volunteer pages", new URL(alex.url()).pathname === "/clubs");
  }),
  journey("cash-only club", async () => {
    const page = await person(); await page.goto(`${BRIDGE}/join`, { waitUntil: "networkidle" }); await page.getByText("No, we can only accept cash or checks").click(); await page.getByRole("button", { name: "Continue" }).click();
    ok("a cash-only club gets a kind stop, with no name or email asked", await page.getByText("Thank you for letting us know").isVisible().catch(() => false) || await page.getByText("Thank you for letting us know").waitFor().then(() => true));
  }),
  journey("tools for trying Bridge", async () => {
    const page = await person(), who = async () => (await (await page.context().request.get(`${BRIDGE}/api/auth/session`)).json())?.user;
    const as = async (name) => { await viewAs(page, name); return who(); };
    ok("view as admin, with no code", (await as("Dana Director"))?.staff === true); await page.waitForLoadState("networkidle"); await page.shot("view-as-admin");
    ok("then switch to a volunteer, who isn't staff", await as("Vic Volunteer").then((u) => u?.email === "volunteer@example.test" && !u.staff)); await page.waitForLoadState("networkidle"); await page.shot("view-as-volunteer");
    ok("then a club advisor", (await as("Avery Advisor"))?.clubs === true);
    ok("another website can't press the buttons", (await fetch(`${BOX}/as`, { method: "POST", headers: { origin: "https://example.com" }, body: "email=director@example.test", redirect: "manual" })).status === 403);
    await page.goto(`${BOX}/codes`); await page.getByRole("button", { name: "Run the checks" }).click(); const result = await page.getByRole("status").innerText({ timeout: 30_000 }); ok(`email codes: ${result.replace(/\s+/g, " ")}`, result.startsWith("All 11 checks passed"));
  }),
  journey("used invite", async () => {
    const page = await person(); await register(page, "/join/computer-lab?invite=InviteTaken001", { name: "Sneaky Pete", email: "pete@example.test", school: "Hillcrest" });
    ok("an invite to a club that has a leader doesn't let a stranger in", await page.getByRole("heading", { name: "Thank you for registering, Sneaky" }).waitFor().then(() => true));
    await page.goto(`${BRIDGE}/join/computer-lab?invite=NotARealCode14`); ok("a dead invite link still leads to the form", await page.getByText("That invitation link is no longer valid", { exact: false }).isVisible());
  }),
  journey("volunteer", async () => {
    await signIn(vol, "volunteer@example.test"); ok("volunteers still land on their dashboard", new URL(vol.url()).pathname === "/dashboard"); await vol.shot("volunteer-dashboard");
    ok("volunteers can't open a club", await denied(vol, `${BRIDGE}/clubs/recTeamReturning1`)); ok("volunteers can't open staff pages", (await status(vol, `${BRIDGE}/admin/clubs`)) === 404);
  }),
]);

await gate(); console.log("Staff");
await journey("staff review", async () => {
  await signIn(boss, "director@example.test", "/admin/clubs"); await boss.getByRole("heading", { name: "To do" }).waitFor(); await boss.shot("staff-todo");
  const row = (name) => boss.locator(".sr-rows > li", { hasText: name }), card = row("Foothill Rotaract"); ok("To do shows no forms until one is opened", !(await boss.locator("main input:visible, main select:visible, main textarea:visible").count())); await card.locator("summary").first().click(); await boss.shot("staff-todo-open"); await card.getByRole("button", { name: "Approve" }).click(); await boss.getByText("Club approved.").waitFor(); await card.waitFor({ state: "detached" });
  ok("approving a new club makes one Team", (await json("/tables.json")).Teams.filter((t) => t.fields["Team Name"] === "Foothill Rotaract").length === 1);
  const pete = row("Sneaky Pete"); await pete.locator("summary").first().click(); ok("staff see who leads the club now", /Current leader\s+Taylor/.test(await pete.innerText()));
  await pete.getByText("Decline instead").click();
  await pete.getByLabel("Note to include in our email (optional)").fill("Taylor already leads this club. Ask them to invite you."); await pete.getByRole("button", { name: "Decline" }).click(); await pete.waitFor({ state: "detached" });
  const open = async (h) => { await boss.goto(`${BRIDGE}/admin/clubs/fundraisers/${h.split("/").at(-1)}`, { waitUntil: "networkidle" }); };
  await open(productHome); await boss.getByLabel(/Note to the club/).fill("Add the flower shop's name."); await boss.getByRole("button", { name: "Request changes" }).click(); await boss.getByText("Changes needed").waitFor(); ok("staff can ask for changes", true);
  await open(ticketHome); await boss.shot("staff-review"); await boss.getByRole("button", { name: "Approve" }).click(); await boss.getByText("Approved", { exact: true }).waitFor(); ok("staff can approve", true);
});
await Promise.all([
  journey("publish", async () => {
    await fetch(`${BOX}/fail/givebutter/2`); await jordan.goto(ticketHome, { waitUntil: "networkidle" }); await jordan.getByRole("button", { name: "Publish" }).click();
    await jordan.getByText("We couldn't open the checkout", { exact: false }).waitFor(); ok("if Givebutter is down, the leader hears it plainly", true); await fetch(`${BOX}/fail/givebutter/0`);
    await jordan.goto(ticketHome, { waitUntil: "networkidle" }); await jordan.getByRole("button", { name: "Publish" }).click(); await jordan.waitForURL(/\/share/); await jordan.getByRole("button", { name: "Download PDF" }).waitFor(); await jordan.waitForFunction(() => ![...document.querySelectorAll("button")].find((b) => b.textContent === "Download PDF").disabled);
    const made = (await json("/campaigns.json")).filter((c) => /Lakeside/.test(c.title)); ok("trying again opens one checkout, not two", made.filter((c) => c.published).length === 1); await jordan.shot("share"); { const c = made.find((c) => c.published); ok("Givebutter gets the club, the type, the description, the button and tips turned on", /^Lakeside[^:]*: Movie Night$/.test(c.title) && /^<p>Join us for a movie night\./.test(c.description) && c.button === "Get movie tickets" && c.tips); }
    // Every design downloads. With a screenshots folder the files are kept, so the QR codes can be scanned.
    const made2 = []; for (const f of ["Poster", "Instagram post", "Story"]) for (const s of ["Photo", "Big type"]) {
      await jordan.getByText(f, { exact: true }).first().click(); await jordan.getByText(s, { exact: true }).first().click();
      await jordan.waitForFunction(() => ![...document.querySelectorAll("button")].find((b) => b.textContent === "Download image").disabled);
      const [file] = await Promise.all([jordan.waitForEvent("download"), jordan.getByRole("button", { name: "Download image" }).click()]); if (shots) await file.saveAs(`${shots}/art-${f}-${s}.png`.replace(/ /g, "-")); made2.push(file.suggestedFilename());
    }
    await jordan.getByText("Poster", { exact: true }).first().click(); await jordan.waitForFunction(() => ![...document.querySelectorAll("button")].find((b) => b.textContent === "Download PDF")?.disabled);
    const [pdf] = await Promise.all([jordan.waitForEvent("download"), jordan.getByRole("button", { name: "Download PDF" }).click()]); if (shots) await pdf.saveAs(`${shots}/art-poster.pdf`);
    ok("six graphics and a PDF download", made2.length === 6 && /\.pdf$/.test(pdf.suggestedFilename()));
    ok("the club's Airtable page row is there once", (await json("/tables.json"))["Team Fundraisers"].filter((f) => f.fields["Givebutter Campaign ID"] === String(made.find((c) => c.published).id)).length === 1);
  }),
  journey("changes", async () => {
    await riley.goto(productHome, { waitUntil: "networkidle" }); ok("the leader sees the note", await riley.getByText("Add the flower shop's name.").isVisible());
    await riley.getByRole("link", { name: "Edit" }).click(); await riley.waitForURL(/edit/); await riley.waitForLoadState("networkidle"); await riley.getByLabel("Describe your fundraiser and why it matters to your club").fill("Send a friend a rose from Rosie's Flowers. Every order helps our project."); ok("the button starts with words that fit", (await riley.getByLabel("Button text").inputValue()) === "Order a flower"); ok("they see how the title will read", await riley.getByText("Riverside Key Club: Valentine's Flower Grams", { exact: false }).isVisible()); await riley.getByLabel("Button text").fill("Send a rose"); await riley.shot("editor-button"); await sendIn(riley);
    await boss.goto(`${BRIDGE}/admin/clubs/fundraisers/${productHome.split("/").at(-1)}`, { waitUntil: "networkidle" }); await boss.getByRole("button", { name: "Approve" }).click(); await boss.getByText("Approved", { exact: true }).waitFor();
    await riley.goto(productHome, { waitUntil: "networkidle" }); ok("a high school club can't publish before its advisor approves", await riley.getByRole("heading", { name: "Get advisor approval" }).first().isVisible() && !(await riley.getByRole("button", { name: "Publish" }).count()));
    const moss = await person(), clubPage = `${BRIDGE}/clubs/recTeamReturning1`; await signIn(moss, "moss@example.test", "/clubs/recTeamReturning1"); await moss.waitForLoadState("networkidle");
    await moss.getByRole("button", { name: "Not at this time" }).click(); await moss.getByRole("heading", { name: "You withdrew your approval" }).first().waitFor(); await riley.goto(productHome, { waitUntil: "networkidle" }); ok("an advisor's no stops it", await riley.getByText("Your advisor has withdrawn approval", { exact: false }).first().isVisible() && !(await riley.getByRole("button", { name: "Publish" }).count()));
    moss.once("dialog", (d) => d.accept()); await moss.getByRole("button", { name: "Approve this club" }).click(); await moss.getByRole("heading", { name: "You approved this club" }).first().waitFor(); await moss.shot("advisor-approved"); ok("an advisor isn't told to publish", !(await moss.getByRole("link", { name: "Publish it" }).count())); ok("a leader isn't offered the advisor's buttons", await riley.goto(clubPage, { waitUntil: "networkidle" }).then(async () => !(await riley.getByRole("button", { name: /Withdraw approval|Yes, I approve/ }).count())));
    await riley.goto(productHome, { waitUntil: "networkidle" }); ok("a yes to the club isn't a yes to the fundraiser", !(await riley.getByRole("button", { name: "Publish" }).count()));
    await moss.goto(clubPage, { waitUntil: "networkidle" }); ok("the advisor sees what needs an answer", await moss.getByText("Awaiting your approval").isVisible()); await moss.shot("advisor-each");
    await moss.getByRole("button", { name: "Don't ask for my approval each time" }).click(); await moss.getByRole("button", { name: "Ask for my approval each time", exact: true }).waitFor(); await riley.goto(productHome, { waitUntil: "networkidle" }); ok("an advisor can leave the club to it", await riley.getByRole("button", { name: "Publish" }).isVisible());
    await moss.getByRole("button", { name: "Ask for my approval each time", exact: true }).click(); await moss.getByRole("button", { name: "Don't ask for my approval each time" }).waitFor(); await riley.goto(`${clubPage}/setup`, { waitUntil: "networkidle" }); ok("students can't turn it off once the advisor asked", await riley.getByText("Your advisor has asked to approve each fundraiser", { exact: false }).isVisible() && !(await riley.getByText("No, just the club").count())); await riley.shot("setup-high");
    await moss.goto(productHome, { waitUntil: "networkidle" }); await moss.shot("advisor-check"); await moss.getByRole("button", { name: "Approve this fundraiser" }).click(); await moss.getByRole("heading", { name: "You approved this fundraiser" }).waitFor();
    await riley.goto(productHome, { waitUntil: "networkidle" }); await riley.getByRole("button", { name: "Publish" }).click(); await riley.waitForURL(/share/); ok("once the advisor approves, they can", true);
    ok("the advisor hears about each fundraiser", (await json("/mail.json")).some((m) => m.to === "moss@example.test" && /Please review/.test(m.subject)));
    const flower = (await json("/tables.json"))["Team Fundraisers"].find((f) => /Riverside.*flower/i.test(f.fields.Name)).fields, checkout = async () => (await json("/campaigns.json")).find((c) => String(c.id) === flower["Givebutter Campaign ID"]).published;
    { const c = (await json("/campaigns.json")).find((c) => String(c.id) === flower["Givebutter Campaign ID"]); ok("what the club changed is what Givebutter gets", c.button === "Send a rose" && /Rosie's Flowers/.test(c.description)); } const shopper = await person(), shop = `${FUND}/give/${flower.Slug}`; await shopper.goto(shop, { waitUntil: "networkidle" }); ok("a public page never shows a student's email", !/riley@/.test(await shopper.content()) && await shopper.getByRole("link", { name: "contact@omelora.org" }).first().isVisible());
    await moss.goto(clubPage, { waitUntil: "networkidle" }); ok("an advisor sees the club's older page too", await moss.getByRole("link", { name: /Riverside Key Club/ }).first().isVisible()); moss.once("dialog", (d) => d.accept()); await moss.getByRole("button", { name: "Withdraw approval" }).click(); await moss.getByRole("heading", { name: "You withdrew your approval" }).first().waitFor();
    await shopper.goto(shop, { waitUntil: "networkidle" }); ok("a paused page says who to write to", await shopper.getByText("For any questions, contact", { exact: false }).isVisible()); ok("an advisor's stop pauses an open page and its checkout", await shopper.getByText("This fundraiser is paused.").isVisible() && !(await shopper.getByRole("link", { name: "Send a rose" }).count()) && !(await checkout())); await shopper.shot("paused"); await shopper.goto(`${FUND}/give/riverside-key-club`, { waitUntil: "networkidle" }); ok("the stop covers the club's older page", await shopper.getByText("This fundraiser is paused.").isVisible() && !(await shopper.locator("givebutter-widget, givebutter-giving-form").count())); await moss.shot("advisor-stopped");
    moss.once("dialog", (d) => d.accept()); await moss.getByRole("button", { name: "Approve this club" }).click(); await moss.getByRole("heading", { name: "You approved this club" }).first().waitFor();
    await shopper.goto(shop, { waitUntil: "networkidle" }); ok("their yes opens it again", await shopper.getByRole("link", { name: "Send a rose" }).isVisible() && await checkout());
  }),
  journey("donation club", async () => {
    await alex.goto(`${BRIDGE}/clubs`, { waitUntil: "networkidle" }); await alex.waitForURL(/\/clubs\/rec/); await alex.shot("workspace-new"); await alex.getByRole("link", { name: "Set up your club" }).click(); await setup(alex); ok("the idea and day from sign-up start the page", (await alex.getByLabel("Last day to donate").inputValue()) === DATE); giveHome = home(alex);
    ok("a donation page doesn't ask for tickets", !(await alex.getByText("If plans change").count())); await sendIn(alex);
  }),
]);

await gate(); console.log("Paying");
const campaigns = await json("/campaigns.json"), tables = await json("/tables.json");
const slugOf = (title) => tables["Team Fundraisers"].find((f) => f.fields.Name.includes(title))?.fields.Slug;
const buy = async (page, slug, fill, button = "Pay") => { await page.goto(`${FUND}/give/${slug}`, { waitUntil: "networkidle" }); await page.locator(".sr-fund-cta").click(); await page.waitForURL(/\/pay\//); for (const [n, q] of Object.entries(fill)) await page.locator(`[name=${n}]`).fill(String(q)); await page.getByRole("button", { name: button, exact: true }).click(); await page.waitForLoadState(); return page.locator("body").innerText(); };
await journey("buying", async () => {
  const buyer = await person(phone), slug = slugOf("Movie Night"); await buyer.goto(`${FUND}/give/${slug}`, { waitUntil: "networkidle" }); await buyer.shot("public-phone");
  ok("the page fits a phone", await buyer.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  ok("a declined card says so", /didn't go through|declined/.test(await buy(buyer, slug, { q0: 1 }, "Pay with a card that fails")));
  ok("a payment goes through", /Thank you/.test(await buy(buyer, slug, { q0: 2, name: "Dana Cruz", email: "dana@example.test" })));
const till = campaigns.find((c) => /Movie Night/.test(c.title) && c.published);
  ok("asking for more than are left is refused", /Sold out/.test(await (await fetch(`${BOX}/pay/${till.path}`, { method: "POST", body: new URLSearchParams({ q0: "2", gift: "0", name: "Too Many", email: "x@example.test" }) })).text()));
  await jordan.goto(ticketHome, { waitUntil: "networkidle" }); const text = await jordan.locator("body").innerText();
  ok("the club sees it, counted once even though Givebutter said it twice", /\$30\b/.test(text) && !/\$60\b/.test(text)); await jordan.shot("fundraiser-live");
  const d = (await json("/tables.json")).Donations.filter((x) => x.fields.Value === 30); ok("Airtable has it once, on the right project", d.length === 1 && d[0].fields["Linked Project"][0] === "recK4yJnH8E1buTX6");
  await jordan.goto(`${ticketHome}/orders`, { waitUntil: "networkidle" }); await jordan.getByRole("button", { name: /Check in: Dana Cruz/ }).click(); await jordan.getByText("2 of", { exact: false }).waitFor(); ok("a guest can be checked in", true); await jordan.shot("guest-list");
});
await journey("sold out, refund, payout", async () => {
  const page = await person(), slug = slugOf("Movie Night"), left = 3 - (await json("/transactions.json")).filter((t) => t.line_items.some((l) => /Student/.test(l.description))).reduce((n, t) => n + t.line_items[0].quantity, 0);
  if (left > 0) await buy(page, slug, { q0: left, name: "Eli Stone" });
  await page.goto(`${FUND}/give/${slug}`, { waitUntil: "networkidle" }); ok("a full event says sold out and hides the button", await page.getByText("Sold out.", { exact: true }).isVisible() && !(await page.getByRole("link", { name: "Get movie tickets" }).count())); await page.shot("public-sold-out");
  const eli = (await json("/transactions.json")).find((t) => t.first_name === "Eli"); await fetch(`${BOX}/refund/${eli.id}`); await fetch(`${BOX}/refund/${eli.id}`);
  await page.goto(`${FUND}/give/${slug}`, { waitUntil: "networkidle" }); ok("a refund gives the seat back", await page.getByRole("link", { name: "Get movie tickets" }).isVisible());
  await buy(page, slugOf("Flower"), { q0: 3, name: "Fay Ortiz" }); await fetch(`${BOX}/payout`);
  await boss.goto(`${BRIDGE}/admin/clubs/numbers`, { waitUntil: "networkidle" }); await boss.getByRole("button", { name: "Check for new payouts" }).click(); await boss.getByText(/more reached the bank/).waitFor(); await boss.reload({ waitUntil: "networkidle" }); const t = await boss.locator("body").innerText(); await boss.shot("staff-numbers");
  ok("collected leaves out the refund", /\$45\n?Collected online|Collected online\n?\s*\$45/.test(t)); ok("Phase 1 money still owed is listed", /Riverside Key Club/.test(t));
});
await journey("old pages", async () => { const page = await person(); ok("Phase 1 pages still open", (await status(page, `${FUND}/give/riverside-key-club`)) === 200); await page.shot("phase-1-page"); ok("an unknown page is a 404", (await status(page, `${FUND}/give/nope`)) === 404); });

await gate(); console.log("Leaders and closing");
await journey("handover", async () => {
  const team = ticketHome.match(/clubs\/(rec\w+)/)[1]; await jordan.goto(`${BRIDGE}/clubs/${team}/people`, { waitUntil: "networkidle" }); await jordan.getByLabel("Their email").fill("sam@example.test"); await jordan.getByText("This person is taking over my role", { exact: false }).click(); await jordan.getByRole("button", { name: "Send invitation" }).click(); await jordan.getByText("Invitation sent", { exact: false }).waitFor();
  const link = (await json("/mail.json")).find((m) => m.to === "sam@example.test").text.match(/http\S+\/invite\/\S+/)[0];
  await riley.goto(link); ok("an invite only works for the person it was sent to", await riley.getByText("This invitation was sent to someone else").isVisible());
  const sam = await person(); await sam.goto(link, { waitUntil: "networkidle" }); await sam.getByRole("link", { name: "Sign in to accept" }).click(); await sam.waitForURL(/signin/); await sam.waitForLoadState("networkidle"); await sam.getByLabel("Email").fill("sam@example.test"); await sam.getByRole("button", { name: "Continue" }).click(); await enter(sam, "sam@example.test"); await sam.waitForLoadState("networkidle"); await sam.getByLabel("Your name").fill("Sam Ito"); await sam.getByRole("button", { name: "Accept" }).click(); await sam.waitForURL(new RegExp(`/clubs/${team}$`));
  ok("the new leader gets the workspace, history included", await sam.getByText("Movie Night").first().waitFor().then(() => true)); await sam.shot("workspace-live");
  ok("the old leader loses access right away", await denied(jordan, `${BRIDGE}/clubs/${team}`));
  sam.on("dialog", (d) => d.accept()); await sam.goto(ticketHome, { waitUntil: "networkidle" }); await sam.getByRole("button", { name: "Close fundraiser" }).click(); await sam.getByText("Thank you for all of your work", { exact: false }).waitFor();
  const page = await person(); await page.goto(`${FUND}/give/${slugOf("Movie Night")}`); ok("a closed fundraiser can't take money", await page.getByText("This fundraiser has ended.").isVisible() && (await json("/campaigns.json")).find((c) => /Movie Night/.test(c.title) && c.items.length)?.published === false);
});
console.log("The public site and how pages look");
await journey("site", async () => {
  const page = await person(); await page.goto(SITE, { waitUntil: "networkidle" }); ok("the homepage has its places and the holiday button", (await page.locator(".cbadge").count()) === 4 && await page.getByRole("link", { name: "Holiday Service Challenge 2026" }).isVisible());
  for (const [name, path] of [["Club login", "/clubs"], ["Volunteer login", "/dashboard"]]) { const visitor = await person(); await visitor.goto(SITE, { waitUntil: "load" }); const link = visitor.locator(".onav-right").getByRole("link", { name }); const href = await link.getAttribute("href"); await link.click(); await visitor.waitForURL(/3000\/signin/); ok(`${name} opens Bridge's sign-in`, href === BRIDGE + path); }
  for (const [tab, text] of [["Why", "Opportunity begins with education."], ["Where", "Local action. Global opportunity."], ["How", "Student clubs come together to raise money"]]) { await page.getByRole("tab", { name: tab }).click(); ok(`the ${tab} tab opens`, await page.getByText(text).first().isVisible()); }
  await page.goto(`${SITE}/activities`, { waitUntil: "networkidle" }); ok("activities show who signed up", (await page.locator(".act-avatars").count()) === 3);
  await page.goto(SITE, { waitUntil: "networkidle" }); await page.getByRole("link", { name: "Fundraise with your club" }).first().click(); await page.waitForURL(/\/clubs$/); await page.getByRole("link", { name: "Register your club" }).first().click(); await page.waitForURL(/3000\/join/); ok("home, to clubs, to registering", true);
  await page.goto(`${SITE}/projects/computer-lab?register=true&team=InviteLakeside`); ok("an old sign-up link carries the club's code to Bridge", page.url() === `${BRIDGE}/join/computer-lab?invite=InviteLakeside`);
  await page.goto(`${SITE}/projects/computer-lab?team=InviteLakeside`, { waitUntil: "load" }); ok("a club's own project link greets it", await page.getByText("we'd love for you to join us on this project", { exact: false }).isVisible());
  ok("refunded gifts don't count toward the project", (await page.locator(".sr-fund-raised").innerText()) === "$45" && !(await page.getByText("Eli", { exact: true }).count()));
});
const club = productHome.match(/.*clubs\/rec\w+/)[0], fund = (h) => `${BRIDGE}/admin/clubs/fundraisers/${h.split("/").at(-1)}`;
const [asRiley, asBoss] = await Promise.all([riley.context().storageState(), boss.context().storageState()]);
await Promise.all([
  journey("proof of delivery", async () => {
    const p = await person();
    await p.goto(`${SITE}/projects/rectGEGtmhox34xT4`, { waitUntil: "networkidle" }); ok("a finished project shows what arrived", await p.getByRole("heading", { name: "The delivery" }).isVisible() && (await p.locator("#delivery img").count()) === 3 && await p.getByText("In October 2025", { exact: false }).isVisible());
    await p.goto(`${SITE}/projects/rec7DT2ErkNy30Ekf`, { waitUntil: "networkidle" }); ok("a project still on its way isn't called done", await p.getByRole("heading", { name: "Where it is now" }).isVisible() && !(await p.getByText("This project is complete").count()));
    await p.goto(`${SITE}/projects/recST5oEjd6o9GOwv`, { waitUntil: "networkidle" }); ok("the Bronx page says when it arrived", await p.getByText("December 18, 2025", { exact: false }).isVisible());
    await p.goto(`${SITE}/fiscal-sponsorship`); ok("anyone can open our books", await p.locator('a[href="https://hcb.hackclub.com/omelora/ledger"]').count() > 0);
    await p.goto(`${SITE}/projects/computer-lab`, { waitUntil: "networkidle" }); await p.locator("footer").getByRole("link", { name: "For advisors and parents" }).click(); await p.waitForURL(/advisors/); await p.waitForTimeout(1000); ok("a footer link opens at the top of the page", await p.evaluate(() => scrollY === 0));
    const letter = await p.request.get(`${SITE}/docs/hack-foundation-irs-letter.pdf`); ok("the IRS letter opens", letter.ok() && letter.headers()["content-type"] === "application/pdf");
    await p.goto(`${SITE}/advisors`); ok("advisors can see who the adult is", await p.getByRole("link", { name: "Chinaza Aham-Neze" }).isVisible());
  }),
  journey("volunteering", async () => {
    const p = await person(); await p.goto(SITE, { waitUntil: "networkidle" }); await p.getByRole("link", { name: "How volunteering works" }).click(); await p.waitForURL(/\/volunteer$/); await p.getByRole("heading", { name: "Volunteer for accessible education" }).waitFor();
    ok("volunteering doesn't mention chapters", !/chapter/i.test(await p.locator("main").innerText()));
    ok("the volunteer page keeps partners' activities apart", await p.getByRole("link", { name: /Translate lessons into Nepali/ }).isVisible() && !(await p.getByText("Letters that were due last year").count()));
    await p.goto(`${SITE}/activities`, { waitUntil: "networkidle" }); await p.getByText("More filters").click(); await p.getByLabel("Who runs it").selectOption("partner"); const list = await p.locator("main").innerText(); ok("the board can show only partners' activities", /Translate lessons into Nepali/.test(list) && !/Write a science lesson/.test(list));
    const late = await person(); await signIn(late, "helper1@example.test", "/start/recActivity000006"); ok("signing in goes back to the activity, and a past due one is closed", /start\/recActivity000006/.test(late.url()) && await late.getByText("isn't open for registration").waitFor().then(() => true) && !(await late.getByRole("button", { name: "Sign up" }).count()));
    await late.goto(`${BRIDGE}/start/recActivity000005`, { waitUntil: "networkidle" }); ok("a partner's activity says who runs it", await late.getByText("Run by Open Lessons Foundation").isVisible() && await late.getByText("doesn't guarantee a placement", { exact: false }).isVisible());
    await late.goto(`${BRIDGE}/start/recActivity000004`, { waitUntil: "networkidle" }); await late.getByRole("button", { name: "Sign up" }).click(); await late.waitForURL(/\/activities\/rec/); ok("a volunteer can sign up for an activity", true); await late.shot("activity-joined");
  }),
  journey("picking who you are", async () => {
    const p = await person(), on = (name) => p.getByRole("radio", { name }); await p.goto(`${BRIDGE}/signin`, { waitUntil: "networkidle" }); ok("sign-in starts on Volunteer, listed first", await on(/^Volunteer/).isChecked() && (await p.getByRole("radio").first().inputValue()) === "volunteer"); await p.shot("signin");
    await p.getByText("Club leader or advisor").click(); ok("a club leader is pointed to registering", await p.getByRole("link", { name: "Register here" }).isVisible()); await p.getByLabel("Email").fill("riley@example.test"); await p.getByRole("button", { name: "Continue" }).click(); await enter(p, "riley@example.test"); await p.waitForURL(/\/clubs\/rec/); ok("and lands on their club", true);
    const v = await person(); await v.goto(`${BRIDGE}/signin?callbackUrl=%2Fclubs`, { waitUntil: "networkidle" }); ok("Club login has the club card picked", await v.getByRole("radio", { name: /^Club leader/ }).isChecked());
  }),
  journey("all club fundraisers", async () => {
    const p = await person(); await p.goto(FUND, { waitUntil: "networkidle" }); const text = await p.locator("main").innerText(); ok("Fundraise opens on every club's fundraiser, with no sign-in", new URL(p.url()).pathname === "/" && /flower/i.test(text) && /Movie Night/.test(text) && /Riverside Key Club/.test(text));
    ok("a draft or one in review isn't listed", !/Foothill/.test(text)); await p.shot("fundraisers"); await p.getByRole("link", { name: /flower/i }).last().click(); await p.waitForURL(/\/give\//); ok("a card opens its page", true);
  }),
  journey("sign out on a phone", async () => {
    const page = await person({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const signOut = async (who) => {
      const menu = page.getByRole("button", { name: /^Your account/ }), button = page.getByRole("button", { name: "Sign out" });
      await page.waitForLoadState("networkidle"); await menu.click(); await button.waitFor(); await page.shot(`phone-account-${who}`);
      await page.keyboard.press("Escape"); ok(`${who}: the account menu closes with Escape`, await button.isHidden());
      await menu.click(); await button.click(); await page.waitForURL(/\/signin/); await page.waitForLoadState("networkidle");
      ok(`${who} can sign out on a phone`, !(await (await page.context().request.get(`${BRIDGE}/api/auth/session`)).json())?.user);
    };
    const as = async (name) => { await viewAs(page, name); };
    for (const [name, who] of [["Dana Director", "director"], ["Vic Volunteer", "volunteer"], ["Avery Advisor", "advisor"]]) { await as(name); await signOut(who); }
    await as("Dana Director"); await page.goto(`${FUND}/admin`); await signOut("fundraise-admin");
  }),
  journey("look at the site", () => inspect("site", [["home", SITE], ["clubs", `${SITE}/clubs`], ["projects", `${SITE}/projects`], ["project", `${SITE}/projects/computer-lab`], ["activities", `${SITE}/activities`], ["teams", `${SITE}/teams`], ["leadership", `${SITE}/team`], ["volunteer", `${SITE}/volunteer`], ["donate", `${SITE}/donate`], ["about", `${SITE}/about`], ["advisors", `${SITE}/advisors`], ["privacy", `${SITE}/privacy`], ["sponsorship", `${SITE}/fiscal-sponsorship`], ["bridge", `${SITE}/bridge`], ["delivered project", `${SITE}/projects/rectGEGtmhox34xT4`], ["project on its way", `${SITE}/projects/rec7DT2ErkNy30Ekf`], ["finished project", `${SITE}/projects/care-supplies-for-100-bronx-kids-recST5oEjd6o9GOwv`]])),
  journey("look at public pages", () => inspect("public", [["fundraisers", FUND], ["product", `${FUND}/give/${slugOf("Flower")}`], ["tickets", `${FUND}/give/${slugOf("Movie Night")}`], ["phase 1", `${FUND}/give/riverside-key-club`], ["sign in", `${BRIDGE}/signin`], ["register", `${BRIDGE}/join/computer-lab`]])),
  journey("look at the workspace", () => inspect("club", [["home", club], ["fundraise", `${club}/fundraisers/new`], ["fundraiser", productHome], ["orders", `${productHome}/orders`], ["share", `${productHome}/share`], ["projects", `${club}/projects`], ["leaders", `${club}/people`]], asRiley)),
  journey("close out the holiday projects", async () => {
    const page = await person(), row = async (table, id) => (await json("/tables.json"))[table].find((r) => r.id === id).fields; await viewAs(page, "Dana Director");
    await page.goto(`${BRIDGE}/dashboard?today=2027-01-04`, { waitUntil: "networkidle" }); const cards = page.locator("article");
    ok("Home shows all three open projects", (await cards.count()) === 3); ok("with each project's clubs", (await page.getByRole("article", { name: /Amina/ }).getByRole("listitem").count()) === 5 && (await page.getByRole("article", { name: /Wasima/ }).getByRole("listitem").count()) === 4);
    ok("and what they reported", /\$70 reported but not yet received/.test(await page.getByRole("article", { name: /Wasima/ }).innerText())); ok("and what to do on January 4", await page.getByRole("heading", { name: "This week" }).isVisible() && await page.getByText("Plan February's fundraiser").isVisible()); await page.shot("director-home");
    await page.goto(`${BRIDGE}/admin/clubs?plan=all&today=2027-01-04`, { waitUntil: "networkidle" }); ok("the whole plan is on To do", (await page.locator("#plan li").count()) === 8);
    const track = `${BRIDGE}/admin/clubs/track?project=recProjectHoliday&today=2027-01-04`, club = (name) => page.locator("details", { hasText: name }), open = async (name) => { await page.goto(track, { waitUntil: "networkidle" }); await club(name).locator("summary").click(); return club(name); };
    ok("December's old note is replaced by today's question", /Confirm their plans and a date/.test(await (await open("Bayfront Key Club")).locator("summary").innerText()));
    let c = await open("Oakridge Key Club"); await c.getByLabel("Proceeds sent").check(); await c.getByLabel("Next step").fill("Typed by hand"); await c.getByRole("button", { name: "Save" }).click(); await c.getByText("Enter the amount raised first.").waitFor(); ok("money can't be sent before there's an amount", true); ok("an error leaves what was typed", await c.getByLabel("Next step").inputValue() === "Typed by hand" && await c.getByLabel("Proceeds sent").isChecked());
    c = await open("Oakridge Key Club"); await c.getByLabel("Next step").fill("Book the screen"); await c.getByLabel("On", { exact: true }).fill("2027-01-06"); await c.getByRole("button", { name: "Save" }).click(); await c.getByText("Saved.").waitFor(); ok("a next step saves to Airtable", (await row("Teams", "recTeamHoliday008"))["Next Action"] === "Book the screen");
    c = await open("Eastview Key Club"); await c.getByLabel("Proceeds received").check(); await c.getByRole("button", { name: "Save" }).click(); await c.getByText("Saved.").waitFor(); const h = await row("Teams History", "recHistHoliday006"); ok("money that arrived is saved, and the amount stays", h["Reported Cents"] === 7000 && !!h["Funds Submitted"]);
    ok("a suggested step is never saved as a note", !(await row("Teams", "recTeamHoliday006"))["Next Action"]);
    await page.goto(track, { waitUntil: "networkidle" }); ok("a club's own page tells staff where it stands", await (async () => { const p = await page.context().newPage(); await p.goto(`${BRIDGE}/clubs/recTeamHoliday008`, { waitUntil: "networkidle" }); const text = await p.locator("main").innerText(); await p.close(); return /Where this club stands/.test(text) && /Book the screen/.test(text); })()); ok("and the club is settled", /Settled/.test(await club("Eastview Key Club").locator("summary").innerText())); await page.shot("track-holiday");
    await page.goto(`${BRIDGE}/dashboard?today=2027-01-04`); ok("Home counts the money once", /\$70 raised/.test((await page.getByRole("article", { name: /Wasima/ }).innerText()).replace(/\s+/g, " ")));
    await page.goto(`${BRIDGE}/admin/clubs/track?find=hillcrest`); ok("any club can be found", await page.getByText("Hillcrest UNICEF Club").last().isVisible()); ok("no page errors closing out", !page.errors.length || console.log(page.errors.slice(0, 3)));
  }),
  journey("a director's volunteer view", async () => {
    const page = await person(), who = async () => (await (await page.context().request.get(`${BRIDGE}/api/auth/session`)).json())?.user; await viewAs(page, "Dana Director");
    await page.getByRole("button", { name: "Volunteer view" }).click(); await page.getByText("You're in your volunteer account", { exact: false }).waitFor(); const v = await who();
    ok("a director can open their volunteer account", v.email === "volunteer@example.test" && v.role === "Volunteer" && !v.staff); ok("and sees no director pages there", (await status(page, `${BRIDGE}/admin/clubs`)) === 404 && (await page.context().request.get(`${BRIDGE}/api/admin/volunteers`)).status() === 403);
    await page.goto(`${BRIDGE}/activities`); await page.getByRole("button", { name: "Return to director view" }).click(); await page.getByRole("button", { name: "Volunteer view" }).waitFor(); ok("and comes back without signing in", (await who()).email === "director@example.test");
    const ask = (p, view) => p.evaluate(async (view) => { const { csrfToken } = await (await fetch("/api/auth/csrf")).json(); await fetch("/api/auth/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ csrfToken, data: { view, viewingFrom: "director@example.test", email: "director@example.test" } }) }); return (await (await fetch("/api/auth/session")).json()).user; }, view);
    const other = await person(); await viewAs(other, "Vic Volunteer"); ok("someone signed in as a volunteer can't become the director", (await ask(other, "director")).email === "volunteer@example.test"); ok("and isn't offered a switch", !(await other.getByRole("button", { name: "Volunteer view" }).count()));
    // Sign-in is renewed once a day, and a background check never saves over a newer one.
    const { encode } = await import("next-auth/jwt"), name = "authjs.session-token", saved = async (path, checkedAt, value) => (await fetch(`${BRIDGE}${path}`, { redirect: "manual", headers: { cookie: `${name}=${value ?? await encode({ token: { email: "director@example.test", role: "Executive Director", personId: "recDirector000001", checkedAt }, secret: "sandbox-only-secret", salt: name, maxAge: 3600 })}` } })).headers.getSetCookie().filter((c) => c.startsWith(name));
    ok("a background check leaves the sign-in cookie alone", !(await saved("/api/auth/session", Date.now())).length && !(await saved("/dashboard", Date.now())).length); ok("and renews it after a day, for another 180", /Expires=/.test((await saved("/api/auth/session", Date.now() - 25 * 3600e3))[0] ?? "") && new Date((await saved("/api/auth/session", Date.now() - 25 * 3600e3))[0].match(/Expires=([^;]+)/)[1]) - Date.now() > 179 * 864e5); ok("a damaged one is cleared", /Max-Age=0|1970/.test((await saved("/api/auth/session", 0, "nonsense"))[0] ?? ""));
    ok("no page errors switching", !page.errors.length || console.log(page.errors.slice(0, 3)));
  }),
  journey("the Executive Director sees every application", async () => {
    const add = async (n, fields) => (await (await fetch("http://localhost:4010/v0/appSandbox/Applications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fields: { "First Name": n, "Last Name": "Applicant", Email: `${n.toLowerCase()}@example.test`, Track: ["Education"], Status: "Submitted", Role: "Volunteer", ...fields } }) })).json()).id;
    const taras = await add("Theo", { Assignee: ["recTrackDirector1"] }), nobodys = await add("Nora", {}); const page = await person(); await viewAs(page, "Dana Director");
    await page.request.post(`${BRIDGE}/api/refresh-applications-cache`); await page.goto(`${BRIDGE}/review-applications`); const row = (n) => page.getByRole("row", { name: new RegExp(`${n} Applicant`) }); await row("Theo").waitFor();
    ok("one assigned to another director shows, with their name", /Tara Track/.test(await row("Theo").innerText())); ok("so does one nobody is assigned to", /No one/.test(await row("Nora").innerText())); await page.shot("all-applications");
    await page.getByLabel("Assigned to").selectOption({ label: "No one" }); ok("and they can be filtered", await row("Nora").isVisible() && !(await row("Theo").count()));
    await page.goto(`${BRIDGE}/dashboard`); ok("Home counts them", await page.getByText(/applications? awaiting review/).first().waitFor().then(() => true, () => false)); await page.getByRole("link", { name: /No one assigned \d+ waiting Oldest from/ }).click(); await page.waitForURL(/assigned=none/); await row("Nora").waitFor(); ok("and opens the ones nobody has", !(await row("Theo").count())); await page.reload(); await row("Nora").waitFor(); ok("a refresh keeps that filter", !(await row("Theo").count()));
    await page.goto(`${BRIDGE}/review-applications`); await row("Nora").getByRole("button", { name: "Nora Applicant" }).click(); await page.locator("#assign-application").selectOption({ label: "Tara Track" }); await page.getByText("Assigned to Tara Track").waitFor(); ok("they can assign it without opening Airtable", (await json("/tables.json")).Applications.find((r) => r.id === nobodys).fields.Assignee?.[0] === "recTrackDirector1");
    await page.keyboard.press("Escape"); ok("Escape closes the application", await page.locator("dialog").count() === 0 && /Tara Track/.test(await row("Nora").innerText())); await row("Nora").getByRole("button", { name: "Approve" }).click(); await page.locator("dialog").getByRole("button", { name: "Add a note" }).click(); await page.locator("dialog textarea").first().fill("Lovely statement"); await page.keyboard.press("Escape"); ok("but not once something is typed", await page.locator("dialog").count() === 1);
    await page.locator("dialog").getByRole("button", { name: "Confirm approval" }).click(); ok("nothing is sent until a rating is picked", (await json("/tables.json")).Applications.find((r) => r.id === nobodys).fields.Status === "Submitted"); await page.locator("dialog").getByText("Good", { exact: true }).click(); await page.locator("dialog").getByRole("button", { name: "Confirm approval" }).click(); await page.getByText("Application approved").waitFor(); await page.goto(`${BRIDGE}/review-applications?status=Accepted`); await row("Nora").getByText("Education").click(); ok("clicking the row opens a past review with its rating and note", /Good\s+Lovely statement/.test(await page.locator("dialog").innerText()));
    const send = (p, id) => p.request.post(`${BRIDGE}/api/applications/review`, { data: { action: "approve", applicationId: id, choice: "Great", phase: "status" } }); ok("and can decide one that isn't theirs", true);
    const tara = await person(); await viewAs(tara, "Tara Track"); const list = await (await tara.request.get(`${BRIDGE}/api/applications?status=Submitted`)).json(); ok("another director can't assign applications", (await tara.request.post(`${BRIDGE}/api/applications/assign`, { data: { applicationIds: [taras], personId: "recChapterDirect1" } })).status() === 403); ok("another director still sees only their own", list.applications.length > 0 && list.applications.every((a) => a.assigneeIds.includes("recTrackDirector1")) && !list.assignees && !list.directors);
    const base = async () => json("/tables.json"), gina = await add("Gina", { Assignee: ["recTrackDirector1"] }), hugo = await add("Hugo", {}), iris = await add("Iris", {});
    await page.request.post(`${BRIDGE}/api/refresh-applications-cache`); await page.goto(`${BRIDGE}/review-applications?assigned=none`); await row("Hugo").waitFor(); await page.getByLabel("Select Hugo Applicant").check(); await page.getByLabel("Select Iris Applicant").check(); ok("selecting doesn't open an application", await page.locator("dialog").count() === 0);
    await page.getByLabel("Assign 2 selected to").selectOption({ label: "Tara Track" }); await page.getByRole("button", { name: "Assign", exact: true }).click(); await page.getByText("2 applications assigned to Tara Track").waitFor(); const given = (await base()).Applications; ok("several can be assigned at once", [hugo, iris].every((x) => given.find((r) => r.id === x).fields.Assignee?.[0] === "recTrackDirector1"));
    await page.goto(`${BRIDGE}/review-applications`); await row("Gina").getByRole("button", { name: "Approve" }).click(); await page.locator("dialog").getByText("Good", { exact: true }).click(); await page.locator("dialog").getByRole("button", { name: "Confirm approval" }).click(); await page.close();
    let joined; for (let i = 0; i < 40 && !joined; i++) { await new Promise((r) => setTimeout(r, 250)); const t = await base(), who = t.People.find((r) => r.fields.Email === "gina@example.test"); joined = who && t["People History"].some((h) => JSON.stringify(h.fields).includes(who.id)) && /Acceptance email failed/.test(t.Applications.find((r) => r.id === gina).fields["Onboarding Details"] ?? ""); }
    ok("closing the page right after approving still creates the volunteer and reaches their email, which has no key here and is noted", joined); const again = await person(); await viewAs(again, "Dana Director"); ok("a decision can't be made twice", (await again.request.post(`${BRIDGE}/api/applications/review`, { data: { action: "reject", applicationId: gina, choice: "Other" } })).status() === 409);
    const make = await person(); await viewAs(make, "Dana Director"); await make.goto(`${BRIDGE}/create-activity`, { waitUntil: "networkidle" }); await make.getByLabel("Activity name").fill("Thank-you cards"); await make.getByLabel("Activity type").selectOption("Care Kits"); await make.getByLabel("Description").fill("Kits for a center."); await make.getByLabel("Start date").fill("2027-01-05"); await make.getByLabel("Hours for completing it").fill("10"); await make.getByRole("button", { name: "Create activity" }).click(); await make.getByText("Thank-you cards\u201d has been created").waitFor(); ok("a new activity clears the form", await make.getByLabel("Activity name").inputValue() === ""); const kept = (await base()).Activities.filter((r) => r.fields["Activity Name"] === "Thank-you cards"); ok("and is saved once with its hours", kept.length === 1 && kept[0].fields["Hours Value"] === 10 && kept[0].fields.Status === "Submitted"); await make.getByRole("link", { name: "Review and approve it" }).click(); await make.getByText("Thank-you cards").first().waitFor();
    await make.goto(`${BRIDGE}/create-activity`, { waitUntil: "networkidle" }); await make.getByLabel("Activity name").fill("Sorting day"); await make.getByLabel("Activity type").selectOption("Service Day"); await make.getByLabel("Organized with").selectOption("Project"); await make.locator("#linked-project").selectOption({ index: 1 }); await make.getByLabel("Description").fill("Sort books."); await make.getByLabel("Start date").fill("2027-01-09"); await make.getByLabel("Time", { exact: true }).fill("10 AM to 1 PM"); await make.getByLabel("Location").fill("Main Library"); await make.getByLabel("Hours for completing it").fill("3"); await make.getByRole("button", { name: "Create activity" }).click(); await make.getByText("Sorting day\u201d has been created").waitFor(); const day = (await base()).Activities.find((r) => r.fields["Activity Name"] === "Sorting day")?.fields; ok("a service day keeps its project, time and place", day?.["Linked Projects"]?.length === 1 && day.Location === "Main Library" && /^Time: 10 AM to 1 PM\nLocation: Main Library/.test(day.Instructions));
    await make.getByRole("link", { name: "Review and approve it" }).click(); await make.getByRole("button", { name: "Sorting day" }).click(); const shown = await make.locator("dialog").innerText(); ok("and the director sees all of it before approving", /Linked to/.test(shown) && /10 AM to 1 PM/.test(shown)); await make.keyboard.press("Escape");
    await make.goto(`${BRIDGE}/admin/clubs`); await make.getByRole("link", { name: /Contact Riverside Key Club/ }).click(); const river = make.locator("details[open]").filter({ hasText: "Riverside Key Club" }); await river.waitFor(); ok("money owed by a completed project opens at the club, with a message to send", /Thank you for raising/.test(await river.innerText())); await river.getByRole("button", { name: "Mark as contacted" }).click(); await river.getByText(/You messaged them/).waitFor(); await make.goto(`${BRIDGE}/admin/clubs`); await make.getByText("Coming up").or(make.locator("#plan")).first().waitFor(); ok("and leaves To do once they've been contacted", !(await make.getByRole("link", { name: /Contact Riverside Key Club/ }).count()));
    const olive = await add("Olive", { "Application Date": "4/26/2026 14:39:36" }), amb = await add("Amber", { Role: "Ambassador" }), boss = await person(); await viewAs(boss, "Dana Director"); await boss.request.post(`${BRIDGE}/api/refresh-applications-cache`); await boss.goto(`${BRIDGE}/review-applications`); const line = (n) => boss.getByRole("row", { name: new RegExp(`${n} Applicant`) }); await line("Olive").waitFor(); ok("an imported application shows the day it was really submitted", /Apr 26, 2026/.test(await line("Olive").innerText()));
    await boss.getByRole("button", { name: "Choose a Volunteer Director" }).click(); const choose = async (email) => { await boss.getByLabel("Volunteer Director's email").fill(email); await boss.getByRole("button", { name: "Save", exact: true }).click(); }; await choose("nobody@example.test"); await boss.getByText("We couldn't find anyone with that email address").waitFor(); await choose("volunteer@example.test"); await boss.getByText("That person isn't a director yet").waitFor(); ok("only a director can be the Volunteer Director", !/assigned to Vic/.test(await boss.locator("main").innerText())); await choose("Track@Example.test"); await boss.getByText("Volunteer Director saved").waitFor(); await boss.getByText(/are assigned to Tara Track/).waitFor();
    ok("a waiting application is theirs straight away", /Tara Track/.test(await line("Olive").innerText())); ok("but not one for another role", /No one/.test(await line("Amber").innerText())); const now = async (id) => (await base()).Applications.find((r) => r.id === id).fields.Assignee?.[0]; for (let i = 0; i < 40 && !(await now(olive)); i++) await new Promise((r) => setTimeout(r, 250)); ok("and Airtable has it too", await now(olive) === "recTrackDirector1" && !(await now(amb)));
    const note = async () => (await json("/mail.json")).filter((m) => m.to === "track@example.test" && /ready for your review/.test(m.subject)); for (let i = 0; i < 20 && !(await note()).length; i++) await new Promise((r) => setTimeout(r, 250)); ok("they get one email about it", (await note()).length === 1 && /within a week/.test(JSON.stringify(await note())));
    const late = await add("Lata", {}), run = (key) => fetch(`${BRIDGE}/api/cron/applications`, { headers: { authorization: `Bearer ${key}` } }); ok("the daily job is private", (await run("wrong")).status === 404 && !(await now(late))); await boss.request.post(`${BRIDGE}/api/refresh-applications-cache`); const seen = await (await tara.request.get(`${BRIDGE}/api/applications?status=Submitted`)).json(); ok("they see a new one before the daily job runs", seen.applications.some((a) => a.id === late) && !("volunteerDirectors" in seen)); ok("they can decide it, and it stays theirs", (await send(tara, late)).status() === 200 && await now(late) === "recTrackDirector1");
    const next = await add("Nell", {}), did = await (await run("sandbox-only-cron")).json(); ok("the daily job assigns what's new and emails them once more", did.assigned >= 1 && await now(next) === "recTrackDirector1" && (await note()).length === 2); ok("and does nothing when nothing is new", (await (await run("sandbox-only-cron")).json()).assigned === 0 && (await note()).length === 2);
    ok("another director can't choose", (await tara.request.post(`${BRIDGE}/api/applications/volunteer-director`, { data: { email: "chapter@example.test" } })).status() === 403); await boss.getByRole("button", { name: "Change", exact: true }).click(); await boss.shot("volunteer-director"); await boss.getByRole("button", { name: "Stop assigning" }).click(); await boss.getByRole("button", { name: "Choose a Volunteer Director" }).waitFor(); ok("it can be turned off", !boss.errors.length);
    const chris = await person(); await viewAs(chris, "Chris Chapter"); ok("and can't decide someone else's", (await send(chris, taras)).status() === 404); ok("no page errors on applications", !page.errors.length || console.log(page.errors.slice(0, 3)));
  }),
  journey("staff keep the group chats", async () => {
    const page = await person(); await viewAs(page, "Dana Director"); await page.goto(`${BRIDGE}/admin/clubs/chats`); await page.getByText("Your group chats").waitFor(); const body = async () => (await page.locator("main").innerText()).replace(/\s+/g, " ");
    ok("the chat new clubs are sent is already there", /For .*(all clubs|other projects)/.test(await body())); ok("and this week's posts", /Monday.*Wednesday.*Friday/.test(await body()));
    await page.getByText("Add a group chat").click(); const add = page.locator("details").filter({ has: page.getByText("Add a group chat") }).locator("form"); ok("the school year is filled in", /^20\d\d-\d\d$/.test(await add.getByLabel("School year").inputValue()));
    await add.getByLabel("Name").fill("Queens Clubs"); await add.getByLabel("Region (optional)").fill("Queens"); await add.getByLabel("Notes (optional)").fill("Riley runs this one."); await add.getByLabel("Invite link").fill("https://ig.me/j/SandboxOnly/"); await add.getByRole("button", { name: "Save" }).click(); ok("a new chat can be saved", await page.locator("summary").filter({ hasText: "Queens Clubs" }).first().waitFor().then(() => true, () => false));
    await page.goto(`${BRIDGE}/admin/clubs/chats`); const row = page.locator("li > details").filter({ hasText: "Queens Clubs" }); await row.locator("summary").first().click(); ok("saving the link clubs are sent names that chat instead of listing it twice", /For .*(all clubs|other projects)/.test(await row.innerText()) && await page.locator("li > details").filter({ hasText: "SandboxOnly" }).count() === 1); ok("it opens to a code, the link and our notes", await row.getByAltText("Code to join Queens Clubs").isVisible() && /ig\.me\/j\/SandboxOnly/.test(await row.innerText()) && /Riley runs this one/.test(await row.innerText())); await page.shot("chats");
    await page.getByText("Add a group chat").click(); await add.getByLabel("Name").fill("Copy"); await add.getByLabel("Invite link").fill("https://ig.me/j/SandboxOnly"); await add.getByRole("button", { name: "Save" }).click(); ok("the same link can't be saved twice", await page.getByText("already saved as Queens Clubs").waitFor().then(() => true, () => false));
    const vic = await person(); await viewAs(vic, "Vic Volunteer"); ok("volunteers can't see the chats", (await status(vic, `${BRIDGE}/admin/clubs/chats`)) === 404); ok("no page errors on chats", !page.errors.length || console.log(page.errors.slice(0, 3)));
  }),
  journey("look at staff pages", () => inspect("staff", [["to do", `${BRIDGE}/admin/clubs`], ["review", fund(giveHome)], ["track", `${BRIDGE}/admin/clubs/track`], ["links", `${BRIDGE}/admin/clubs/links`], ["chats", `${BRIDGE}/admin/clubs/chats`], ["holiday clubs", `${BRIDGE}/admin/clubs/track?project=recProjectWinter1`], ["director home", `${BRIDGE}/dashboard`], ["projects", `${BRIDGE}/admin/clubs/projects`], ["fundraisers", `${BRIDGE}/admin/clubs/fundraisers`], ["money", `${BRIDGE}/admin/clubs/numbers`], ["ideas", `${BRIDGE}/admin/clubs/catalog`]], asBoss)),
]);
for (const [name, page] of Object.entries({ jordan, riley, alex, boss, vol })) ok(`no page errors for ${name}`, !page.errors.length || console.log(page.errors.slice(0, 3)));
await finish();
