// How long Bridge's everyday pages take, and whether they jump. Run a production build against slow services first:
//   SANDBOX_AIRTABLE_MS=250 SANDBOX_CLUBS=850 node sandbox/services.mjs
//   node sandbox/run.mjs bridge build && node sandbox/run.mjs bridge start
//   node sandbox/speed.mjs
import { chromium } from "playwright-core";
const BOX = "http://localhost:4010", BRIDGE = "http://localhost:3000";
const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
await context.addInitScript(() => {
  window.__cls = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: "layout-shift", buffered: true });
});
const page = await context.newPage(); page.setDefaultTimeout(15_000);
const as = async (name) => { await page.goto(BOX); await page.getByRole("button", { name: new RegExp(`^${name}`) }).click(); await page.waitForURL((u) => u.origin === BRIDGE && !u.pathname.startsWith("/signin")); await page.waitForLoadState("networkidle"); };
/** From the click to the first thing that changes in the page, then to the page itself. */
async function click(label, link, heading, wait = 300) {
  await page.waitForTimeout(wait);
  await page.evaluate(() => { window.__cls = 0; });
  const target = link(page).first(); await target.waitFor();
  const times = await target.evaluate((el, title) => new Promise((done) => {
    const from = performance.now(); let first = 0;
    const main = () => document.querySelector("main") ?? document.body, before = main().innerText;
    const tick = () => {
      const now = performance.now() - from, h1 = document.querySelector("h1")?.textContent ?? "", busy = document.querySelector("main [role=status][aria-label], main .animate-pulse");
      if (!first && (main().innerText !== before || busy)) first = now;
      if ((h1.toLowerCase().includes(title.toLowerCase()) && !busy) || now > 12_000) return done({ first: first || now, ready: now });
      requestAnimationFrame(tick);
    };
    el.click(); requestAnimationFrame(tick);
  }), heading);
  await page.waitForTimeout(500);
  console.log(label.padEnd(34), `first change ${String(Math.round(times.first)).padStart(5)} ms   ready ${String(Math.round(times.ready)).padStart(5)} ms   jump ${(await page.evaluate(() => window.__cls)).toFixed(3)}`);
}
const nav = (name) => (p) => p.locator("aside").getByRole("link", { name, exact: true });
const tab = (name) => (p) => p.getByRole("navigation", { name: "Fundraising" }).getByRole("link", { name, exact: true });
await as("Dana");
const tabs = await (async () => { await page.goto(`${BRIDGE}/admin/clubs`); return page.getByRole("navigation", { name: "Fundraising" }).getByRole("link").allInnerTexts(); })();
await page.goto(`${BRIDGE}/dashboard`); await page.waitForLoadState("networkidle");
for (const round of ["first visit", "again"]) {
  console.log(`\n${round}`);
  await click("Fundraising", nav("Fundraising"), tabs[0]);
  for (const t of [...tabs.slice(1), tabs[0]]) await click(`  ${t}`, tab(t), t);
  await click("Review Applications", nav("Review Applications"), "Applications");
  await click("Review Hours", nav("Review Hours"), "Hours");
  await click("Volunteers", nav("Volunteers"), "Volunteers");
  await click("Home", nav("Home"), "Welcome");
}
await as("Vic"); console.log("\nvolunteer");
await click("My Activities", nav("My Activities"), "My Activities"); await click("Hours", nav("Hours"), "Hours"); await click("Home", nav("Home"), "Hello"); await click("My Activities again", nav("My Activities"), "My Activities");
await browser.close();
