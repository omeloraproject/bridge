// A pretend Stripe. It refuses what the real one refuses, and signs its messages the same way.
import { createHmac } from "node:crypto";

export function stripe({ id, json, page, read, esc, web, fundraise }) {
  const sessions = new Map(), once = new Map(), refunds = new Map(), payouts = new Map(), now = () => Math.floor(Date.now() / 1000);
  let fail = 0;
  const nested = (text) => { const out = {}; for (const [k, v] of new URLSearchParams(text)) { const keys = k.match(/[^[\]]+/g); let at = out; keys.forEach((key, i) => { if (i === keys.length - 1) at[key] = v; else at = at[key] ??= {}; }); } return out; };
  const paid = () => [...sessions.values()].filter((s) => s.payment_status === "paid"), byIntent = (pi) => paid().find((s) => s.payment_intent.id === pi);
  const refuse = (res, message, status = 400) => json(res, status, { error: { message } });
  async function send(type, object) {
    const body = JSON.stringify({ id: id("evt_"), type, livemode: false, data: { object } }), t = now();
    const r = await fetch(`${fundraise}/api/stripe/webhook`, { method: "POST", headers: { "stripe-signature": `t=${t},v1=${createHmac("sha256", "sandbox-stripe-secret").update(`${t}.${body}`).digest("hex")}` }, body }).catch((e) => ({ status: 0, text: async () => String(e) }));
    return `${r.status} ${await r.text()}`;
  }
  async function api(req, res, [thing, sub, sid, act], url) {
    if (req.headers.authorization !== "Bearer sk_test_sandbox") return refuse(res, "Invalid API Key", 401);
    if (fail > 0) { fail--; return refuse(res, "Sandbox outage", 503); }
    if (thing === "checkout" && req.method === "POST" && !sid) {
      const key = req.headers["idempotency-key"]; if (key && once.has(key)) return json(res, 200, once.get(key));
      const b = nested(await read(req)), lines = Object.values(b.line_items ?? {}), wait = Number(b.expires_at) - now();
      if (wait < 1800 || wait > 86400) return refuse(res, "The `expires_at` timestamp must be between 30 minutes and 24 hours from Checkout Session creation.");
      if (!lines.length || lines.some((l) => !(Number(l.quantity) > 0) || !/^\d+$/.test(l.price_data?.unit_amount) || !l.price_data.product_data?.name)) return refuse(res, "Invalid line_items");
      if (Object.values(b.metadata ?? {}).some((v) => v.length > 500)) return refuse(res, "Metadata values can have up to 500 characters");
      if (Object.values(b.custom_fields ?? {}).some((f) => f.label.custom.length > 50)) return refuse(res, "Labels can have up to 50 characters");
      const sess = id("cs_test_", 24), s = { id: sess, object: "checkout.session", url: `${web}/stripe-pay/${sess}`, status: "open", payment_status: "unpaid", livemode: false, created: now(), expires_at: Number(b.expires_at), success_url: b.success_url, cancel_url: b.cancel_url,
        amount_total: lines.reduce((n, l) => n + Number(l.quantity) * Number(l.price_data.unit_amount), 0), metadata: b.metadata ?? {}, intent_metadata: b.payment_intent_data?.metadata ?? {}, capture: b.payment_intent_data?.capture_method, lines, custom_fields: Object.values(b.custom_fields ?? {}).map((f) => ({ key: f.key, label: f.label, text: { value: null } })), customer_details: null, payment_intent: null };
      sessions.set(sess, s); if (key) once.set(key, s); return json(res, 200, s);
    }
    if (thing === "checkout") {
      const s = sessions.get(sid); if (!s) return refuse(res, "No such session", 404);
      if (act === "expire") { if (s.status !== "open") return refuse(res, "Only open sessions can be expired"); s.status = "expired"; }
      return json(res, 200, s);
    }
    if (thing === "payment_intents") { const s = byIntent(sub); return s ? json(res, 200, { id: sub, metadata: s.intent_metadata }) : refuse(res, "No such payment", 404); }
    if (thing === "refunds") return refunds.has(sub) ? json(res, 200, refunds.get(sub)) : refuse(res, "No such refund", 404);
    if (thing === "payouts") return payouts.has(sub) ? json(res, 200, payouts.get(sub)) : refuse(res, "No such payout", 404);
    if (thing === "balance_transactions") {
      // One at a time, to prove every page is read.
      const all = paid().filter((s) => s.payout === url.searchParams.get("payout")).map((s) => ({ id: `txn_${s.payment_intent.id}`, source: s.payment_intent.latest_charge })), after = url.searchParams.get("starting_after"), from = after ? all.findIndex((x) => x.id === after) + 1 : 0;
      return json(res, 200, { has_more: from + 1 < all.length, data: all.slice(from, from + 1) });
    }
    return refuse(res, "Not in the sandbox", 404);
  }
  async function pay(req, res, sid) {
    const s = sessions.get(sid); if (!s || s.status === "expired") return page(res, "<h1>This checkout has expired</h1>", 404);
    if (s.status === "complete") return page(res, "<h1>You're all done here</h1>");
    if (req.method === "GET") return page(res, `<p><b>Pretend Stripe checkout.</b> No real money.</p><h1>$${(s.amount_total / 100).toFixed(2)}</h1><ul>${s.lines.map((l) => `<li>${esc(l.quantity)} × ${esc(l.price_data.product_data.name)}</li>`).join("")}</ul><form method=post><p><label>${esc(s.custom_fields[0]?.label.custom)} <input name=name value="Pat Buyer"></label></p><p><label>Email <input name=email value="pat@example.test"></label></p><button name=result value=ok>Pay</button> <button name=result value=fail>Pay with a card that fails</button></form><p><a href="${esc(s.cancel_url)}">Go back</a></p>`);
    const f = new URLSearchParams(await read(req)); if (f.get("result") === "fail") return page(res, `<h1>Your card was declined</h1><a href="">Try again</a>`);
    const pi = id("pi_"), fee = Math.round(s.amount_total * 0.029 + 30);
    s.status = "complete"; s.payment_status = "paid"; s.customer_details = { email: f.get("email"), name: "Card Holder" }; if (s.custom_fields[0]) s.custom_fields[0].text.value = f.get("name");
    s.payment_intent = { id: pi, created: now(), latest_charge: { object: "charge", id: id("ch_"), payment_intent: pi, payment_method_details: { type: "card", card: { wallet: null } }, 
      // Like the real one, the fee comes later unless we asked to wait for it.
      balance_transaction: s.capture === "automatic" ? { fee } : null } };
    // "quiet" is Stripe's message never arriving, so only the thank-you page knows.
    if (f.get("result") !== "quiet") s.hooks = await Promise.all([send("checkout.session.completed", { id: s.id }), send("checkout.session.completed", { id: s.id })]);
    res.writeHead(303, { location: s.success_url.replace("{CHECKOUT_SESSION_ID}", s.id) }); return res.end();
  }
  return async (req, res, url) => {
    const [, top, a, ...rest] = url.pathname.split("/");
    if (top === "stripe") return api(req, res, a === "v1" ? rest : [], url);
    if (top === "stripe-pay") return pay(req, res, a);
    if (top === "stripe-fail") { fail = Number(a); return json(res, 200, { fail }); }
    if (top === "stripe-sessions.json") return json(res, 200, [...sessions.values()]);
    if (top === "stripe-resend") return json(res, 200, { result: await send("checkout.session.completed", { id: a }) });
    if (top === "stripe-refund") { const s = byIntent(a), r = { id: id("re_"), object: "refund", amount: Number(rest[0] ?? s.amount_total), status: rest[1] ?? "succeeded", payment_intent: a }; refunds.set(r.id, r); return json(res, 200, { id: r.id, results: [await send("refund.created", { id: r.id }), await send("refund.updated", { id: r.id })] }); }
    if (top === "stripe-payout") { const p = { id: id("po_"), status: "paid", arrival_date: now(), reconciliation_status: "completed" }; payouts.set(p.id, p); for (const s of paid()) s.payout ??= p.id; return json(res, 200, { id: p.id, result: await send("payout.reconciliation_completed", { id: p.id }) }); }
    return json(res, 404, {});
  };
}
