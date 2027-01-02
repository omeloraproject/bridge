// A pretend Airtable, Givebutter, Stripe, inbox and Postgres, all in memory. Nothing here reaches the internet, unless you turn on real codes for one address at /codes.
//   node sandbox/services.mjs
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { stripe } from "./stripe.mjs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { compile } from "./formula.mjs";
import { seed } from "./seed.mjs";
import { tools } from "./tools.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const BRIDGE = "http://localhost:3000", FUNDRAISE = "http://localhost:3100";
export const PORTS = { db: 54329, web: 4010 };
const id = (prefix, n = 14) => prefix + randomBytes(24).toString("base64").replace(/[^a-zA-Z0-9]/g, "").slice(0, n);

// Postgres
const db = new PGlite();
const migrations = join(here, "../prisma/migrations");
for (const name of readdirSync(migrations).sort()) {
  const file = join(migrations, name, "migration.sql");
  if (existsSync(file)) await db.exec(readFileSync(file, "utf8"));
}
await new PGLiteSocketServer({ db, port: PORTS.db, host: "127.0.0.1", maxConnections: 20 }).start();

// State
const started = new Date().toISOString();
const tables = new Map(Object.entries(structuredClone(seed)).map(([t, rows]) => [t, new Map(Object.entries(rows).map(([rid, fields]) => [rid, { id: rid, createdTime: started, fields }]))]));
const mail = [], campaigns = new Map(), transactions = new Map(), payouts = new Map();
/** Set with /fail/givebutter/<count>, to test recovery. */
let givebutterFailures = 0;

const json = (res, status, body) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const page = (res, body, status = 200) => { res.writeHead(status, { "content-type": "text/html; charset=utf-8" }); res.end(`<!doctype html><meta name=viewport content="width=device-width"><title>Sandbox</title><style>body{font:16px/1.5 system-ui;max-width:640px;margin:40px auto;padding:0 20px}input,button{font:inherit;padding:8px}</style>${body}`); };
const read = req => new Promise(done => { let s = ""; req.on("data", c => s += c); req.on("end", () => done(s)); });
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Real Airtable is slow and has hundreds of clubs. SANDBOX_AIRTABLE_MS=250 SANDBOX_CLUBS=850 acts like it, for speed checks. */
const SLOW = Number(process.env.SANDBOX_AIRTABLE_MS) || 0;
for (let n = 0; n < (Number(process.env.SANDBOX_CLUBS) || 0); n++) { const rid = `recExtra${String(n).padStart(9, "0")}`; tables.get("Teams").set(rid, { id: rid, createdTime: started, fields: { "Team Name": `Extra Club ${n + 1}`, Status: "Prospect" } }); }

/** Set with /fail/airtable/writes, /fail/airtable/all and /fail/airtable/off, to test an outage. */
let airtableDown = "";
async function airtable(req, res, url) {
  if (airtableDown === "all" || (airtableDown === "writes" && req.method !== "GET")) return json(res, 503, { error: "Sandbox outage" });
  if (SLOW) await new Promise((done) => setTimeout(done, SLOW));
  const [, , , table, rid] = url.pathname.split("/").map(decodeURIComponent);
  if (!tables.has(table)) return json(res, 404, { error: `No table ${table}` });
  const rows = tables.get(table);
  if (req.method === "GET" && rid) return rows.has(rid) ? json(res, 200, rows.get(rid)) : json(res, 404, { error: "NOT_FOUND" });
  if (req.method === "GET") {
    const formula = url.searchParams.get("filterByFormula");
    const test = formula ? compile(formula) : () => true;
    const all = [...rows.values()].filter(test), at = Number(url.searchParams.get("offset")) || 0;
    return json(res, 200, { records: all.slice(at, at + 100), ...(all.length > at + 100 ? { offset: String(at + 100) } : {}) });
  }
  const body = JSON.parse(await read(req));
  // Like the real one: files sent back by ID stay, and the rest are deleted.
  const keep = (now, next) => Object.fromEntries(Object.entries(next).map(([k, v]) => [k, k === "Photos" && Array.isArray(v) ? v.map((x) => now.Photos?.find((y) => y.id === x.id) ?? x) : v]));
  const clean = fields => Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null && v !== undefined));
  if (req.method === "POST") {
    const row = { id: id("rec"), createdTime: new Date().toISOString(), fields: clean(body.fields) };
    rows.set(row.id, row); return json(res, 200, row);
  }
  if (req.method === "PATCH" && !rid && body.performUpsert && Array.isArray(body.records)) {
    const keys = body.performUpsert.fieldsToMergeOn;
    return json(res, 200, { records: body.records.map((r) => {
      let row = [...rows.values()].find((x) => keys.every((k) => x.fields[k] === r.fields[k]));
      if (!row) rows.set((row = { id: id("rec"), createdTime: new Date().toISOString(), fields: {} }).id, row);
      row.fields = clean({ ...row.fields, ...r.fields }); return row;
    }) });
  }
  if (req.method === "PATCH" && !rid && Array.isArray(body.records) && body.records.length <= 10) {
    if (body.records.some((r) => !rows.has(r.id))) return json(res, 422, {});
    return json(res, 200, { records: body.records.map((r) => { const row = rows.get(r.id); row.fields = clean({ ...row.fields, ...keep(row.fields, r.fields) }); return row; }) });
  }
  if (req.method === "PATCH" && rid) {
    const row = rows.get(rid); if (!row) return json(res, 404, {});
    row.fields = clean({ ...row.fields, ...keep(row.fields, body.fields) }); return json(res, 200, row);
  }
  return json(res, 400, { error: "Not in the sandbox" });
}

/** Files for a record, kept in memory. Set /fail/uploads/<count> to test recovery. */
let uploadFailures = 0;
const files = new Map();
async function upload(req, res, url) {
  if (uploadFailures > 0) { uploadFailures--; return json(res, 503, { error: "Sandbox outage" }); }
  const [, , , rid, field] = url.pathname.split("/").map(decodeURIComponent), body = JSON.parse(await read(req)), row = [...tables.values()].map((t) => t.get(rid)).find(Boolean);
  if (!row) return json(res, 404, {}); if (Buffer.byteLength(body.file, "base64") > 5 * 1024 * 1024) return json(res, 413, {});
  const key = id("att"), link = `http://localhost:4010/attachments/${key}`; files.set(key, { type: body.contentType, bytes: Buffer.from(body.file, "base64") });
  (row.fields[field] ??= []).push({ id: key, url: link, thumbnails: { large: { url: link } }, filename: body.filename, type: body.contentType, size: Buffer.byteLength(body.file, "base64") }); return json(res, 200, row);
}

async function givebutter(req, res, url) {
  if (givebutterFailures > 0) { givebutterFailures--; return json(res, 503, { message: "Sandbox outage" }); }
  const parts = url.pathname.split("/").slice(3); // after /gb/v1
  const body = req.method === "GET" ? {} : JSON.parse(await read(req) || "{}");
  if (parts[0] === "campaigns" && req.method === "POST" && parts.length === 1) {
    const button = (body.settings ?? []).find((s) => s.name === "custom_donate_text")?.value;
    if (!body.title || body.title.length > 150 || (button?.length ?? 0) > 100) return json(res, 422, { message: "The given data was invalid." });
    const c = { id: String(campaigns.size + 101), code: id("", 6).toUpperCase(), type: body.type, title: body.title, description: body.description, tips: !(body.settings ?? []).find((s) => s.name === "remove_tips_increase_fee")?.value, button: button ?? (body.type === "event" ? "Donate & Tickets" : "Donate"), published: false, items: [] };
    // Like the real one: the address is the title and the code, and the code alone is a dead link.
    c.path = `${c.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${c.code.toLowerCase()}`; c.url = `https://givebutter.com/${c.path}`;
    campaigns.set(c.id, c); return json(res, 201, { data: c });
  }
  if (parts[0] === "campaigns") {
    const c = campaigns.get(parts[1]); if (!c) return json(res, 404, {});
    if (parts[2] === "items" && req.method === "POST") { const item = { id: id("itm_", 8), ...body }; c.items.push(item); return json(res, 201, { data: item }); }
    if (req.method === "PATCH" || req.method === "PUT") Object.assign(c, body);
    return json(res, 200, { data: c });
  }
  if (parts[0] === "transactions") { const t = transactions.get(parts[1]); return t ? json(res, 200, { data: t }) : json(res, 404, {}); }
  if (parts[0] === "payouts") { const p = payouts.get(parts[1]); return p ? json(res, 200, { data: p }) : json(res, 404, {}); }
  return json(res, 404, {});
}

const soldOf = (c, item) => [...transactions.values()].filter(t => t.campaign_id === c.id && !t.refunded).flatMap(t => t.line_items).filter(l => l.description === item.name).reduce((n, l) => n + l.quantity, 0);
async function webhook(event, data) {
  const r = await fetch(`${FUNDRAISE}/api/givebutter/webhook`, { method: "POST", headers: { signature: "sandbox-webhook-secret", "content-type": "application/json" }, body: JSON.stringify({ event, data }) }).catch(e => ({ status: 0, text: async () => String(e) }));
  return `${r.status} ${await r.text()}`;
}

async function checkout(req, res, url) {
  const c = [...campaigns.values()].find(c => c.path === url.pathname.split("/")[2]);
  if (!c?.published) return page(res, "<h1>This page isn't open</h1>", 404);
  if (req.method === "GET") return page(res, `<p><b>Pretend Givebutter checkout.</b> No real money.</p><h1>${esc(c.title)}</h1>${c.description ?? ""}<p><small>Button on the Givebutter page: <b>${esc(c.button)}</b></small></p><form method=post>${c.items.map((it, n) => { const left = it.total_quantity == null ? null : it.total_quantity - soldOf(c, it); return `<p><label>${esc(it.name)} ($${it.price}) ${left === null ? "" : left > 0 ? `${left} left` : "<b>Sold out</b>"} <input type=number min=0 ${left === null ? "" : `max=${left}`} name=q${n} value=0></label></p>`; }).join("")}<p><label>Extra gift $<input name=gift value="${esc(url.searchParams.get("amount") ?? (c.items.length ? 0 : 25))}"></label></p><p><label>Name <input name=name value="Jordan Buyer"></label></p><p><label>Email <input name=email value="buyer@example.test"></label></p><button name=result value=ok>Pay</button> <button name=result value=fail>Pay with a card that fails</button></form>`);
  const f = new URLSearchParams(await read(req));
  if (f.get("result") === "fail") return page(res, `<h1>Payment didn't go through</h1><p>Your card was declined. You weren't charged.</p><a href="">Try again</a>`);
  const lines = c.items.flatMap((it, n) => { const quantity = Number(f.get("q" + n) || 0); return quantity ? [{ type: "ticket", description: it.name, quantity, price: it.price, total: it.price * quantity }] : []; });
  for (const [n, it] of c.items.entries()) if (it.total_quantity != null && Number(f.get("q" + n) || 0) > it.total_quantity - soldOf(c, it)) return page(res, `<h1>Sold out</h1><p>${esc(it.name)} doesn't have that many left. You weren't charged.</p>`);
  const gift = Number(f.get("gift") || 0); if (gift > 0) lines.push({ type: "donation", description: "Donation", quantity: 1, price: gift, total: gift });
  const amount = lines.reduce((s, l) => s + l.total, 0); if (!amount) return page(res, "<h1>Pick something first</h1>");
  const [first_name, ...rest] = f.get("name").split(" ");
  const t = { id: id("txn_", 10), campaign_id: c.id, campaign_code: c.code, status: "succeeded", method: "card", amount, fee: Math.round(amount * 2.9 + 30) / 100, fee_covered: 0, first_name, last_name: rest.join(" "), email: f.get("email"), created_at: new Date().toISOString(), line_items: lines, payout_id: null, refunded: false, utm_parameters: Object.fromEntries([...url.searchParams].filter(([k]) => k.startsWith("utm_"))) };
  transactions.set(t.id, t);
  const hook = await webhook("transaction.succeeded", t);
  const again = await webhook("transaction.succeeded", t);
  return page(res, `<h1>Thank you!</h1><p>Payment ${t.id} for $${amount.toFixed(2)}.</p><p><small>Webhook: ${esc(hook)}<br>Sent twice on purpose: ${esc(again)}</small></p>`);
}

const till = stripe({ id, json, page, read, esc, web: `http://localhost:${PORTS.web}`, fundraise: FUNDRAISE });
const byHand = tools({ db, tables, mail, id });
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (await byHand.handle(req, res, url, read)) return;
    const [, top, a, b] = url.pathname.split("/");
    if (top.startsWith("stripe")) return await till(req, res, url);
    if (top === "v0") return await airtable(req, res, url);
    if (top === "upload") return await upload(req, res, url);
    if (top === "attachments") { const f = files.get(a); if (!f) return json(res, 404, {}); res.writeHead(200, { "content-type": f.type }); return res.end(f.bytes); }
    if (top === "gb") return await givebutter(req, res, url);
    if (top === "pay") return await checkout(req, res, url);
    if (top === "photos") { const file = join(here, "../../omelora-v2/public/imgs", a.replace(/[^\w.-]/g, "")); if (!existsSync(file)) return json(res, 404, {}); res.writeHead(200, { "content-type": extname(file) === ".png" ? "image/png" : "image/jpeg" }); return res.end(readFileSync(file)); }
    if (top === "mail" && req.method === "POST") { const m = { ...JSON.parse(await read(req)), at: new Date().toISOString() }; if (m.once && mail.some((x) => x.once === m.once)) return json(res, 200, { ok: true }); mail.unshift(m); await byHand.deliver(m); return json(res, 200, { ok: true }); }
    if (top === "mail.json") return json(res, 200, mail);
    if (top === "tables.json") return json(res, 200, Object.fromEntries([...tables].map(([t, rows]) => [t, [...rows.values()]])));
    if (top === "campaigns.json") return json(res, 200, [...campaigns.values()]);
    if (top === "transactions.json") return json(res, 200, [...transactions.values()]);
    if (top === "fail" && a === "airtable") { airtableDown = b === "off" ? "" : b; return json(res, 200, { airtableDown }); }
    if (top === "fail" && a === "uploads") { uploadFailures = Number(b); return json(res, 200, { uploadFailures }); }
    if (top === "fail" && a === "givebutter") { givebutterFailures = Number(b); return json(res, 200, { givebutterFailures }); }
    if (top === "refund") { const t = transactions.get(a); const amount = b ? Number(b) : t.amount; if (!b) t.refunded = true; return page(res, esc(await webhook("refund.created", { id: id("ref_", 6), transaction_id: a, amount, type: b ? "partial" : "full" }))); }
    if (top === "payout") { const p = { id: id("pay_", 6), status: "paid", paid_at: new Date().toISOString() }; payouts.set(p.id, p); for (const t of transactions.values()) t.payout_id ??= p.id; return json(res, 200, p); }
    if (top === "webhook-test") return json(res, 200, { result: await webhook(a, Object.fromEntries(url.searchParams)) });
    return page(res, "<h1>Nothing here</h1><p><a href=\"/\">Back to the start</a></p>", 404);
  } catch (error) { console.error(error); json(res, 500, { error: String(error?.message ?? error) }); }
}).listen(PORTS.web, "127.0.0.1", () => console.log(`Sandbox ready: http://localhost:${PORTS.web}`));
