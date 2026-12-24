// A pretend Airtable, Givebutter, inbox and Postgres, all in memory. Nothing here reaches the internet, unless you turn on real codes for one address at /codes.
//   node sandbox/services.mjs
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { compile } from "./formula.mjs";
import { seed } from "./seed.mjs";
import { FUNDRAISE, PORTS } from "./ports.mjs";
import { tools } from "./tools.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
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

async function airtable(req, res, url) {
  const [, , , table, rid] = url.pathname.split("/").map(decodeURIComponent);
  if (!tables.has(table)) return json(res, 404, { error: `No table ${table}` });
  const rows = tables.get(table);
  if (req.method === "GET" && rid) return rows.has(rid) ? json(res, 200, rows.get(rid)) : json(res, 404, { error: "NOT_FOUND" });
  if (req.method === "GET") {
    const formula = url.searchParams.get("filterByFormula");
    const test = formula ? compile(formula) : () => true;
    return json(res, 200, { records: [...rows.values()].filter(test) });
  }
  const body = JSON.parse(await read(req));
  const clean = fields => Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null && v !== undefined));
  if (req.method === "POST") {
    const row = { id: id("rec"), createdTime: new Date().toISOString(), fields: clean(body.fields) };
    rows.set(row.id, row); return json(res, 200, row);
  }
  if (req.method === "PATCH" && rid) {
    const row = rows.get(rid); if (!row) return json(res, 404, {});
    row.fields = clean({ ...row.fields, ...body.fields }); return json(res, 200, row);
  }
  return json(res, 400, { error: "Not in the sandbox" });
}

async function givebutter(req, res, url) {
  if (givebutterFailures > 0) { givebutterFailures--; return json(res, 503, { message: "Sandbox outage" }); }
  const parts = url.pathname.split("/").slice(3); // after /gb/v1
  const body = req.method === "GET" ? {} : JSON.parse(await read(req) || "{}");
  if (parts[0] === "campaigns" && req.method === "POST" && parts.length === 1) {
    const c = { id: String(campaigns.size + 101), code: id("", 6).toUpperCase(), type: body.type, title: body.title, published: false, items: [] };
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

/** Just enough of Google Drive to save files in folders. See what's there at /drive.json. */
const driveFiles = new Map();
async function google(req, res, url) {
  const path = url.pathname.replace("/google", ""), chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
  if (path === "/token") return json(res, 200, { access_token: "sandbox" });
  if (req.headers.authorization !== "Bearer sandbox") return json(res, 401, {});
  if (path === "/drive/v3/files" && req.method === "GET") { const [, name, parent] = url.searchParams.get("q").match(/^name = '([^']+)' and '([^']+)' in parents/); return json(res, 200, { files: [...driveFiles.values()].filter((f) => f.name === name && f.parents[0] === parent).map(({ id }) => ({ id })) }); }
  if (path === "/drive/v3/files") { const f = { id: id("drv", 10), ...JSON.parse(body) }; driveFiles.set(f.id, f); return json(res, 200, { id: f.id }); }
  if (path === "/upload/drive/v3/files") { const text = body.toString("latin1"), f = { id: id("drv", 10), ...JSON.parse(text.match(/\r\n\r\n(\{.*?\})\r\n--/s)[1]), bytes: body.length, saves: 1 }; driveFiles.set(f.id, f); return json(res, 200, { id: f.id, webViewLink: `https://drive.google.com/file/d/${f.id}/view` }); }
  const old = driveFiles.get(path.split("/").pop()); if (!old) return json(res, 404, {});
  Object.assign(old, { bytes: body.length, saves: old.saves + 1 }); return json(res, 200, { id: old.id, webViewLink: `https://drive.google.com/file/d/${old.id}/view` });
}

const soldOf = (c, item) => [...transactions.values()].filter(t => t.campaign_id === c.id && !t.refunded).flatMap(t => t.line_items).filter(l => l.description === item.name).reduce((n, l) => n + l.quantity, 0);
async function webhook(event, data) {
  const r = await fetch(`${FUNDRAISE}/api/givebutter/webhook`, { method: "POST", headers: { signature: "sandbox-webhook-secret", "content-type": "application/json" }, body: JSON.stringify({ event, data }) }).catch(e => ({ status: 0, text: async () => String(e) }));
  return `${r.status} ${await r.text()}`;
}

async function checkout(req, res, url) {
  const c = [...campaigns.values()].find(c => c.code === url.pathname.split("/")[2]);
  if (!c?.published) return page(res, "<h1>This page isn't open</h1>", 404);
  if (req.method === "GET") return page(res, `<p><b>Pretend Givebutter checkout.</b> No real money.</p><h1>${esc(c.title)}</h1><form method=post>${c.items.map((it, n) => { const left = it.total_quantity == null ? null : it.total_quantity - soldOf(c, it); return `<p><label>${esc(it.name)} ($${it.price}) ${left === null ? "" : left > 0 ? `${left} left` : "<b>Sold out</b>"} <input type=number min=0 ${left === null ? "" : `max=${left}`} name=q${n} value=0></label></p>`; }).join("")}<p><label>Extra gift $<input name=gift value="${esc(url.searchParams.get("amount") ?? (c.items.length ? 0 : 25))}"></label></p><p><label>Name <input name=name value="Jordan Buyer"></label></p><p><label>Email <input name=email value="buyer@example.test"></label></p><button name=result value=ok>Pay</button> <button name=result value=fail>Pay with a card that fails</button></form>`);
  const f = new URLSearchParams(await read(req));
  if (f.get("result") === "fail") return page(res, `<h1>Payment didn't go through</h1><p>Your card was declined. You weren't charged.</p><a href="">Try again</a>`);
  const lines = c.items.flatMap((it, n) => { const quantity = Number(f.get("q" + n) || 0); return quantity ? [{ type: "ticket", description: it.name, quantity, price: it.price, total: it.price * quantity }] : []; });
  for (const [n, it] of c.items.entries()) if (it.total_quantity != null && Number(f.get("q" + n) || 0) > it.total_quantity - soldOf(c, it)) return page(res, `<h1>Sold out</h1><p>${esc(it.name)} doesn't have that many left. You weren't charged.</p>`);
  const gift = Number(f.get("gift") || 0); if (gift > 0) lines.push({ type: "donation", description: "Donation", quantity: 1, price: gift, total: gift });
  const amount = lines.reduce((s, l) => s + l.total, 0); if (!amount) return page(res, "<h1>Pick something first</h1>");
  const [first_name, ...rest] = f.get("name").split(" ");
  const t = { id: id("txn_", 10), campaign_id: c.id, campaign_code: c.code, status: "succeeded", method: "card", amount, fee: Math.round(amount * 2.9 + 30) / 100, fee_covered: 0, first_name, last_name: rest.join(" "), email: f.get("email"), created_at: new Date().toISOString(), line_items: lines, payout_id: null, refunded: false };
  transactions.set(t.id, t);
  const hook = await webhook("transaction.succeeded", t);
  const again = await webhook("transaction.succeeded", t);
  return page(res, `<h1>Thank you!</h1><p>Payment ${t.id} for $${amount.toFixed(2)}.</p><p><small>Webhook: ${esc(hook)}<br>Sent twice on purpose: ${esc(again)}</small></p>`);
}

const byHand = tools({ db, tables, mail, id });
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (await byHand.handle(req, res, url, read)) return;
    const [, top, a, b] = url.pathname.split("/");
    if (top === "v0") return await airtable(req, res, url);
    if (top === "google") return await google(req, res, url);
    if (top === "drive.json") return json(res, 200, [...driveFiles.values()]);
    if (top === "gb") return await givebutter(req, res, url);
    if (top === "pay") return await checkout(req, res, url);
    if (top === "photos") { const file = join(here, "../../omelora-v2/public/imgs", a.replace(/[^\w.-]/g, "")); if (!existsSync(file)) return json(res, 404, {}); res.writeHead(200, { "content-type": extname(file) === ".png" ? "image/png" : "image/jpeg" }); return res.end(readFileSync(file)); }
    if (top === "mail" && req.method === "POST") { const m = { ...JSON.parse(await read(req)), at: new Date().toISOString() }; mail.unshift(m); await byHand.deliver(m); return json(res, 200, { ok: true }); }
    if (top === "mail.json") return json(res, 200, mail);
    if (top === "tables.json") return json(res, 200, Object.fromEntries([...tables].map(([t, rows]) => [t, [...rows.values()]])));
    if (top === "campaigns.json") return json(res, 200, [...campaigns.values()]);
    if (top === "transactions.json") return json(res, 200, [...transactions.values()]);
    if (top === "fail" && a === "givebutter") { givebutterFailures = Number(b); return json(res, 200, { givebutterFailures }); }
    if (top === "refund") { const t = transactions.get(a); const amount = b ? Number(b) : t.amount; if (!b) t.refunded = true; return page(res, esc(await webhook("refund.created", { id: id("ref_", 6), transaction_id: a, amount, type: b ? "partial" : "full" }))); }
    if (top === "payout") { const p = { id: id("pay_", 6), status: "paid", paid_at: new Date().toISOString() }; payouts.set(p.id, p); for (const t of transactions.values()) t.payout_id ??= p.id; return json(res, 200, p); }
    if (top === "webhook-test") return json(res, 200, { result: await webhook(a, Object.fromEntries(url.searchParams)) });
    return page(res, "<h1>Nothing here</h1><p><a href=\"/\">Back to the start</a></p>", 404);
  } catch (error) { console.error(error); json(res, 500, { error: String(error?.message ?? error) }); }
}).listen(PORTS.web, "127.0.0.1", () => console.log(`Sandbox ready: http://localhost:${PORTS.web}`));
