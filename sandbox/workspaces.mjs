// Check who can open what on the team side, in real browsers, against the sandbox. Start it fresh first:
//   node sandbox/services.mjs    node sandbox/run.mjs bridge
//   node sandbox/workspaces.mjs [folder for screenshots]
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { done, guard, ok, person, signIn } from "./people.mjs";
import { BRIDGE } from "./ports.mjs";

/** Each page, the words only it shows, and the permission it needs. */
const PAGES = [
  ["/team", "What's waiting in each department.", "overview"], ["/team/access", "Pick which departments each person can open", "executive"], ["/team/projects", "Project details are edited in Airtable", "projects"],
  ["/marketing/studio", "What are you making?", "marketing"], ["/marketing/planner", "Bridge doesn't post for you", "marketing"], ["/marketing/studio/new?template=event", "What to say under the post", "marketing"],
  ["/admin/clubs", "Money and results", "fundraising"], ["/admin/clubs/numbers", "Money and results", "fundraising"], ["/admin/clubs/catalog", "Money and results", "fundraising"],
  ["/review-hours", "Review Hours", "volunteers"], ["/roundup", "Roundup", "volunteers"], ["/review-applications", "Review Applications", "volunteers"],
  ["/volunteers", "Volunteers", "volunteers.manage"], ["/create-activity", "Create Activity", "volunteers.manage"], ["/review-activities", "Review Activities", "volunteers.manage"],
  ["/clubs/recTeamReturning1", "Fundraise", "fundraising"],
];
const ROUTES = [
  ["/api/marketing/assets", "GET", "marketing"], ["/api/marketing/plan", "PATCH", "marketing"], ["/api/pending-review-counts", "GET", "volunteers"], ["/api/hours?status=All", "GET", "volunteers"], ["/api/hours/review", "POST", "volunteers"], ["/api/roundup", "GET", "volunteers"],
  ["/api/refresh-hours-cache", "POST", "volunteers"], ["/api/admin/volunteers", "GET", "volunteers.manage"], ["/api/admin/insights", "GET", "volunteers.manage"], ["/api/admin/activities", "GET", "volunteers.manage"], ["/api/activities", "PATCH", "volunteers.manage"], ["/api/person-hours?personId=recHelper00000001", "GET", "volunteers.manage"],
];
const main = (page) => page.locator("main").innerText().catch(() => "");
/** Try every address by typing it in, and every API directly. Only what they have should open. */
async function tryAll(who, page, has) {
  const tab = await person({ storageState: await page.context().storageState() }), wrong = [], left = [...PAGES], tabs = [tab, await tab.context().newPage(), await tab.context().newPage()];
  await Promise.all(tabs.map(async (tab) => { for (let next = left.shift(); next; next = left.shift()) {
    const [path, words, needs] = next;
    await tab.goto(BRIDGE + path, { waitUntil: "load" }); const want = has.includes(needs); let open = false;
    for (let i = 0; i < 15; i++) { const text = await main(tab); open = text.includes(words) && !/can't find|not found|doesn't exist/i.test(text); if (open || (!want && i > 1)) break; await tab.waitForTimeout(200); }
    if (open !== want) wrong.push(`${path} ${open ? "opened" : "didn't open"}`);
  } }));
  const statuses = await tab.evaluate(async (routes) => Promise.all(routes.map(async ([path, method]) => (await fetch(path, { method, ...(method === "GET" ? {} : { body: "{}", headers: { "Content-Type": "application/json" } }) })).status)), ROUTES);
  ROUTES.forEach(([path, method, needs], i) => { const refused = [401, 403, 404].includes(statuses[i]); if (refused === has.includes(needs)) wrong.push(`${method} ${path} said ${statuses[i]}`); });
  ok(`${who} can open exactly what they should`, !wrong.length, wrong.join("; ")); await tab.context().close();
}
const switcher = (page) => page.getByRole("button", { name: /Switch to another part of Bridge/ }).first();
async function places(page) { await switcher(page).click(); const names = await page.locator("aside [id] a").allInnerTexts(); await page.keyboard.press("Escape"); return names.map((n) => n.trim()).join(", "); }

const [boss, track, chapter, mara] = await Promise.all(["director", "track", "chapter", "mara"].map((n) => signIn(`${n}@example.test`)));
const EVERYTHING = ["overview", "executive", "marketing", "volunteers", "volunteers.manage", "fundraising", "projects"];

await guard("the usual access", Promise.all([
  (async () => { await switcher(boss).waitFor(); const seen = await places(boss); ok("the Executive Director sees every department", seen === "Overview, Marketing, Volunteers, Fundraising, Projects, My work", seen); await tryAll("the Executive Director", boss, EVERYTHING); })(),
  (async () => { await switcher(track).waitFor(); const seen = await places(track); ok("a Track Director sees Volunteers and their own pages", seen === "Volunteers, My work", seen); await tryAll("a Track Director", track, ["volunteers", "volunteers.manage"]); })(),
  tryAll("a Chapter Director", chapter, ["volunteers"]),
  (async () => { await mara.getByText("Hello, Mara!").waitFor(); ok("a title alone gives nothing", !(await switcher(mara).count())); await tryAll("someone with only a title", mara, []); })(),
]));

let replay;
await guard("giving access", (async () => {
  await boss.goto(`${BRIDGE}/team/access`, { waitUntil: "networkidle" }); await boss.shot("access");
  const card = boss.locator("li", { hasText: "Mara Marketing" }); await card.locator("summary").click(); await card.getByLabel(/^Marketing/).check(); await card.locator("form").first().scrollIntoViewIfNeeded(); await boss.shot("access-open", false);
  boss.on("request", (r) => { if (r.headers()["next-action"]) replay ??= { headers: r.headers(), body: r.postDataBuffer() }; });
  await card.getByRole("button", { name: "Save" }).click(); await card.getByText("Saved. It works right away.").first().waitFor(); ok("the Executive Director can give Marketing to one person", true);
  await tryAll("the Marketing Director", mara, ["marketing"]);
  // The menu comes from the session, which is looked up again after five minutes. A new sign-in is the same lookup.
  const fresh = await signIn("mara@example.test"); await switcher(fresh).waitFor(); const seen = await places(fresh); ok("their menu shows Marketing and their own volunteering", seen === "Marketing, My work", seen);
  await switcher(fresh).click(); await fresh.shot("switcher", false); await fresh.locator("aside").getByRole("link", { name: "Marketing", exact: true }).click(); await fresh.waitForURL(/marketing\/studio/); await fresh.locator("aside").getByRole("link", { name: "Planner" }).click(); await fresh.waitForURL(/planner/); ok("the menu has Studio and Planner", true);
  const cover = await fresh.evaluate(async () => (await fetch("/api/clubs/cover/nope")).status); ok("Marketing can't read clubs' private pictures", cover === 404);
})());

await guard("skipping the page", (async () => {
  // Send the Executive Director's own save again, signed in as someone else.
  const send = (page) => page.context().request.post(`${BRIDGE}/team/access`, { headers: { "next-action": replay.headers["next-action"], "content-type": replay.headers["content-type"], accept: "text/x-component", origin: BRIDGE }, data: replay.body });
  const before = await rows(); await send(mara); await send(track); ok("nobody else can change access by sending the request themselves", (await rows()) === before);
  async function rows() { await boss.goto(`${BRIDGE}/team/access`, { waitUntil: "networkidle" }); return boss.locator("main").innerText(); }
})());

await guard("several departments", (async () => {
  const card = boss.locator("li", { hasText: "Chris Chapter" }); await card.locator("summary").click(); await card.getByLabel(/^Marketing/).check(); await card.getByLabel(/^Projects/).check(); await card.getByRole("button", { name: "Save" }).click(); await card.getByText("Saved. It works right away.").first().waitFor();
  await tryAll("someone with three departments", chapter, ["marketing", "volunteers", "projects"]);
  await boss.getByLabel("The email they sign in with").fill("nobody@example.test"); const add = boss.locator("section", { hasText: "Add someone" }); await add.getByLabel(/^Marketing/).check(); await add.getByRole("button", { name: "Give access" }).click(); await add.getByText(/can't find that email/).waitFor(); ok("only real people can be added", true);
})());

await guard("taking access away", (async () => {
  await boss.goto(`${BRIDGE}/team/access`, { waitUntil: "networkidle" });
  for (const name of ["Mara Marketing", "Tara Track"]) { const card = boss.locator("li", { hasText: name }); await card.locator("summary").click(); for (const box of await card.getByRole("checkbox").all()) await box.uncheck(); await card.getByRole("button", { name: "Save" }).click(); await card.getByText("Saved. It works right away.").first().waitFor(); }
  await Promise.all([tryAll("someone whose access was just removed", mara, []), tryAll("a director whose access was just removed", track, [])]);
  const card = boss.locator("li", { hasText: "Tara Track" }); await card.getByRole("button", { name: "Use their role's usual access" }).click(); await boss.waitForTimeout(1200); await tryAll("a director set back to usual", track, ["volunteers", "volunteers.manage"]);
})());

await guard("everyone else", Promise.all([
  (async () => { const page = await signIn("volunteer@example.test"); await page.getByText("Hello, Vic!").waitFor(); ok("volunteers keep the menu they had", !(await switcher(page).count()) && (await page.locator("aside nav a").allInnerTexts()).join() === "Home,My Activities,Hours,My Profile"); await tryAll("a volunteer", page, []); })(),
  (async () => { const page = await signIn("riley@example.test"); await page.waitForURL(/clubs/); await page.waitForLoadState("networkidle"); ok("club leaders keep the menu they had", !(await switcher(page).count())); const tab = PAGES.filter(([p]) => !p.startsWith("/clubs")); let leaked = ""; for (const [path, words] of tab) { await page.goto(BRIDGE + path); await page.waitForTimeout(150); if ((await main(page)).includes(words)) leaked += path; } ok("a club leader can't open any team page", !leaked, leaked); })(),
]));

await guard("how it looks", (async () => {
  const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"), state = await boss.context().storageState();
  await Promise.all([[1360, 900, "computer"], [390, 844, "phone"]].map(async ([width, height, where]) => {
    const page = await person({ storageState: state, viewport: { width, height }, isMobile: where === "phone" });
    for (const [name, path] of [["overview", "/team"], ["access", "/team/access"], ["projects", "/team/projects"], ["volunteers-home", "/dashboard"]]) {
      await page.goto(BRIDGE + path, { waitUntil: "networkidle" }); if (name === "overview") await switcher(page).click(); await page.waitForTimeout(300); await page.addScriptTag({ content: axe });
      const found = await page.evaluate(async () => { const wide = document.documentElement.scrollWidth - innerWidth, { violations } = await window.axe.run({ exclude: [["nextjs-portal"]] }, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }); return [...(wide > 0 ? [`${wide}px too wide`] : []), ...violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" , ")}`)]; });
      ok(`${name} on a ${where}`, !found.length, found.join("; ")); await page.shot(`${name}-${where}`);
    }
  }));
})());
await done();
