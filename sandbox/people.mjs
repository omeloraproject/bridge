// Shared by the browser checks: a browser, signing in, and counting what passed.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { BOX, BRIDGE } from "./ports.mjs";

export const shots = process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
export const browser = await chromium.launch();
let passed = 0; const failures = [];
export const ok = (what, value, more = "") => { if (value) { passed++; console.log("  ok  ", what); } else { failures.push(what); console.log("  FAIL", what, more); } };
export const guard = (name, work) => work.catch(async (e) => { failures.push(`${name}: ${String(e).split("\n").slice(0, 3).join(" ")}`); console.log("  FAIL", name, String(e).slice(0, 600)); if (shots) for (const [i, p] of browser.contexts().flatMap((c) => c.pages()).entries()) await p.screenshot({ path: `${shots}/fail-${name}-${i}.png` }).catch(() => {}); });
export const json = async (path) => (await fetch(BOX + path)).json();
export async function person(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true, ...options }); context.setDefaultTimeout(12_000);
  await context.route(/unpkg\.com/, (r) => r.abort()); const page = await context.newPage(); page.errors = []; page.on("pageerror", (e) => page.errors.push(String(e)));
  page.shot = (name, fullPage = true) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage }); return page;
}
/** Sign in the normal way, with the code from the pretend inbox. */
export async function signIn(email) {
  const page = await person(); await page.goto(`${BRIDGE}/signin`, { waitUntil: "networkidle", timeout: 40_000 }); await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Continue" }).click(); await page.getByLabel("Six-digit code").waitFor();
  let code; for (let i = 0; i < 60 && !code; i++) { code = (await json("/mail.json")).find((m) => m.to === email && /^\d{3}-\d{3} is your /.test(m.subject))?.subject.slice(0, 7); if (!code) await page.waitForTimeout(200); }
  await page.getByLabel("Six-digit code").fill(code); await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 30_000 }); return page;
}
export async function done() { await browser.close(); console.log(`\n${passed} passed, ${failures.length} failed`); for (const f of failures) console.log(" -", f); process.exit(failures.length ? 1 : 0); }
