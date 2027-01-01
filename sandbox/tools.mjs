// Two pages for trying Bridge by hand, on this computer only:
//   /        pick anyone and see Bridge as them, without an email code
//   /codes   see the code email, check the rules for codes, and send one code to a real inbox
// Bridge has no "skip the code" setting. This puts a code straight into the pretend database, then uses Bridge's normal sign-in.
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BRIDGE = "http://localhost:3000", FUNDRAISE = "http://localhost:3100", SITE = "http://localhost:3200", HERE = "http://localhost:4010";
const SECRET = "sandbox-only-secret"; // the same made-up one as in run.mjs
const REAL_LIMIT = 10;
const hash = (s) => createHash("sha256").update(s).digest("hex");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
export const codeIn = (subject) => subject.match(/^(\d{3})-(\d{3}) is your /)?.slice(1).join("") ?? null;

const STYLE = `
*{box-sizing:border-box}body{margin:0;font:16px/1.5 Inter,system-ui,sans-serif;color:#111;background:#fff}main{max-width:820px;margin:0 auto;padding:32px 20px 80px}
.bar{background:#fff4cc;padding:10px 20px;text-align:center;font-size:15px}nav{display:flex;gap:20px;flex-wrap:wrap;max-width:820px;margin:0 auto;padding:20px 20px 0}nav a[aria-current]{color:#111;font-weight:600;text-decoration:none}
h1{font-size:30px;line-height:1.2;letter-spacing:-.02em;margin:0 0 8px}h2{font-size:20px;margin:40px 0 4px}p{margin:0 0 12px}.soft{color:#5b5b58}a{color:#006ecf}
.people{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));margin-top:12px}.people button{width:100%;height:100%;text-align:left;font:inherit;background:#fff;border:1.5px solid #e2e2de;border-radius:14px;padding:14px 16px;cursor:pointer;color:inherit}
.people button:hover{border-color:#0094ff;background:#f3faff}.people b,.people span{display:block}.people span{color:#5b5b58;font-size:15px;overflow-wrap:anywhere}button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid #006ecf;outline-offset:2px}
.go{font:600 16px Inter,system-ui,sans-serif;border:0;border-radius:999px;background:#006ecf;color:#fff;padding:12px 22px;cursor:pointer}.go.plain{background:#fff;color:#111;border:1.5px solid #cfcfca}.go:disabled{opacity:.5}
input{font:inherit;padding:11px 14px;border:1.5px solid #8f8f89;border-radius:12px;min-width:min(300px,100%)}form.row{display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin:12px 0}label{display:grid;gap:4px;font-weight:500}
.card{border:1.5px solid #e2e2de;border-radius:16px;padding:18px;margin-top:14px}.code{font:700 34px ui-monospace,Menlo,monospace;letter-spacing:.06em}iframe{width:100%;height:470px;border:1.5px solid #e2e2de;border-radius:12px;margin-top:12px}ul.checks{list-style:none;padding:0}ul.checks li{padding:6px 0}.bad{color:#b00020}.good{color:#1c7a00}`;

export function tools({ db, tables, mail, id }) {
  const rows = (t) => [...tables.get(t).values()];
  /** Set on /codes. Codes for this one address also go to its real inbox. */
  let real = null;

  const page = (res, here, body, status = 200) => {
    res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY" });
    const link = (href, label) => `<a href="${href}"${href === here ? ' aria-current="page"' : ""}>${label}</a>`;
    res.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Bridge test copy</title><style>${STYLE}</style><div class="bar">Test copy on this computer. Everyone here is made up, and nothing you do changes the real Bridge.</div><nav>${link("/", "View as someone")}${link("/codes", "Test email codes")}${link("/inbox", "All test emails")}${link("/data", "Data")}</nav><main>${body}</main></html>`);
  };
  const redirect = (res, to, headers = {}) => { res.writeHead(303, { location: to, ...headers }); res.end(); };
  /** Only these pages may press the buttons, not another website you have open. */
  const ours = (req) => req.headers.host === "localhost:4010" && req.headers.origin === HERE;

  function everyone() {
    const teams = new Map(rows("Teams").map((t) => [t.id, t.fields["Team Name"]]));
    const people = rows("People").map(({ fields: f }) => ({ name: `${f["First Name"]} ${f["Last Name"]}`, email: f.Email, role: list(f["Latest Role"])[0] ?? "Volunteer" }));
    const inClubs = (who, terms, link, status) => rows(who).map((p) => ({
      name: p.fields.Name, email: p.fields.Email,
      role: [...new Set(rows(terms).filter((t) => list(t.fields[link]).includes(p.id) && String(t.fields[status]).toLowerCase() === "approved" && !t.fields["End Date"]).flatMap((t) => list(t.fields.Team)).map((t) => teams.get(t)))].join(", "),
    })).filter((p) => p.role && p.email);
    const staff = (p) => p.role.endsWith("Director");
    return [
      ["Admin", "Runs Bridge. The Executive Director sees everything, including clubs and money.", people.filter(staff)],
      ["Volunteers", "Finds activities and logs hours.", people.filter((p) => !staff(p))],
      ["Club leaders", "Plans fundraisers for their club.", inClubs("Captains", "Captains History", "Captain", "Access Status")],
      ["Club advisors", "Can look at their club's fundraisers.", inClubs("Advisors", "Advisors History", "Advisor", "Verification")],
    ].filter(([, , who]) => who.length);
  }

  async function viewAs(res, email) {
    if (!everyone().some(([, , who]) => who.some((p) => p.email === email))) return page(res, "", "<h1>That person isn't in the test copy</h1>", 404);
    const code = String(parseInt(randomBytes(4).toString("hex"), 16) % 1_000_000).padStart(6, "0"), address = email.toLowerCase();
    await db.query('DELETE FROM "VerificationToken" WHERE identifier = $1', [address]);
    await db.query('INSERT INTO "VerificationToken" (identifier, token, expires) VALUES ($1, $2, $3)', [address, hash(`${address}:${hash(code + SECRET)}`), new Date(Date.now() + 60_000).toISOString()]);
    redirect(res, `${BRIDGE}/api/auth/callback/email?${new URLSearchParams({ callbackUrl: "/dashboard", token: code, email: address })}`);
  }

  const people = (res) => page(res, "/", `<h1>View Bridge as someone</h1><p class="soft">Pick a person to open Bridge as them. No email code needed. Come back here to switch.</p>
    ${everyone().map(([title, about, who]) => `<h2>${title}</h2><p class="soft">${about}</p><div class="people">${who.map((p) => `<form method="post" action="/as"><input type="hidden" name="email" value="${esc(p.email)}"><button><b>${esc(p.name)}</b><span>${esc(p.role)}</span></button></form>`).join("")}</div>`).join("")}
    <h2>Someone who isn't signed in</h2><p class="soft">Signs you out of the test copy only.</p><form method="post" action="/out"><button class="go plain">Sign out and open the sign-in page</button></form>
    <h2>Other test pages</h2><p><a href="${BRIDGE}/join/computer-lab">Register a club</a> · <a href="${SITE}">Website</a> · <a href="${FUNDRAISE}/give/riverside-key-club">Donation page</a></p><p class="soft">Changes last until the test copy is restarted.</p>`);

  const latest = () => mail.find((m) => codeIn(m.subject));
  function codes(res, extra = "") {
    const m = latest(), code = m && codeIn(m.subject);
    page(res, "/codes", `<h1>Test email codes</h1>${extra}
    <h2>1. Check the rules</h2><p>Asks Bridge for real codes and tries to break them: wrong, used, old and expired codes.</p><form method="post" action="/codes/check"><button class="go">Run the checks</button></form>
    <h2>2. See the email</h2><p>Sign in with a test person's email, such as volunteer@example.test, then come back here. Nothing is sent for real.</p><p><a href="${BRIDGE}/signin" target="_blank" rel="noopener">Open the sign-in page</a></p>
    ${m ? `<div class="card"><p>Newest code, for ${esc(m.to)}:</p><p class="code">${code.slice(0, 3)}-${code.slice(3)}</p><button class="go plain" onclick="navigator.clipboard.writeText('${code.slice(0, 3)}-${code.slice(3)}').then(()=>this.textContent='Copied')">Copy code</button><iframe title="How the email looks" sandbox srcdoc="${esc(m.html ?? "")}"></iframe></div>` : ""}
    <h2>3. Send one to a real inbox</h2><p>This checks that the email really arrives. It uses your real email service, only for the address you type, and at most ${REAL_LIMIT} times until the test copy restarts.</p>
    ${real ? `<div class="card" id="real"><p>Real codes are on for <b>${esc(real.to)}</b>.</p><ol><li><a href="${BRIDGE}/signin" target="_blank" rel="noopener">Open the sign-in page</a> and enter that address.</li><li>Find the email and enter the code.</li></ol>
      <ul class="checks">${real.log.map((l) => `<li class="${l.ok ? "good" : "bad"}">${esc(l.text)}</li>`).join("") || "<li>No code sent yet.</li>"}</ul><p><a href="/codes">Refresh</a></p><form method="post" action="/codes/real/off"><button class="go plain">Turn off real emails</button></form></div>`
    : `<form class="row" method="post" action="/codes/real"><label>Your email<input type="email" name="email" required maxlength="200" autocomplete="email"></label><button class="go">Turn on for this address</button></form>`}`);
  }

  /** Go through Bridge's own sign-in over the network, the way a browser does. */
  async function check() {
    const email = `code-check-${id("", 8).toLowerCase()}@example.test`, person = id("rec");
    tables.get("People").set(person, { id: person, createdTime: new Date().toISOString(), fields: { "First Name": "Code", "Last Name": "Check", Email: email, Status: "Active" } });
    const results = [], add = (text, ok) => results.push({ text, ok: !!ok });
    const ask = async () => {
      const before = mail.length, first = await fetch(`${BRIDGE}/api/auth/csrf`), { csrfToken } = await first.json();
      // The same cookie can be set twice. Like a browser, keep the last one.
      const cookies = [...new Map(first.headers.getSetCookie().map((c) => c.split(";")[0]).map((c) => [c.split("=")[0], c])).values()].join("; ");
      await fetch(`${BRIDGE}/api/auth/signin/email`, { method: "POST", redirect: "manual", headers: { cookie: cookies, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ csrfToken, email, callbackUrl: "/dashboard" }) });
      return mail.length > before ? mail.find((m) => m.to === email) : null;
    };
    const enter = async (code) => (await fetch(`${BRIDGE}/api/auth/callback/email?${new URLSearchParams({ callbackUrl: "/dashboard", token: code, email })}`, { redirect: "manual" })).headers.getSetCookie().some((c) => /^authjs\.session-token=[^;]+/.test(c));
    try {
      const one = await ask(); add("Asking for a code sends an email", one); if (!one) return results;
      const a = codeIn(one.subject); add("The subject starts with the code", a);
      add("The email has a code and no sign-in link", one.text.includes(`${a?.slice(0, 3)}-${a?.slice(3)}`) && !/https?:/.test(one.text) && !/<a\s/i.test(one.html ?? ""));
      add("A wrong code is refused", !(await enter(a === "000000" ? "000001" : "000000")));
      const b = codeIn((await ask())?.subject ?? ""); add("Asking again sends a new code", b && b !== a);
      add("The old code stops working", !(await enter(a)));
      add("The new code signs you in", await enter(b));
      add("A used code can't be used again", !(await enter(b)));
      const c = codeIn((await ask())?.subject ?? ""); await db.query('UPDATE "VerificationToken" SET expires = $1 WHERE identifier = $2', [new Date(Date.now() - 1000).toISOString(), email]);
      add("A code older than an hour is refused", c && !(await enter(c)));
      const d = codeIn((await ask())?.subject ?? ""); for (let i = 0; i < 10; i++) await enter(d === "111111" ? "222222" : "111111");
      add("After 10 wrong tries, even the right code is refused", d && !(await enter(d)));
      await ask(); add("After 5 codes in an hour, no more are sent", !(await ask()));
    } catch (error) { add(`Couldn't finish. Is the Bridge test copy running? (${error.message})`, false); } finally { tables.get("People").delete(person); }
    return results;
  }

  function resendKey() {
    if (process.env.SANDBOX_RESEND_URL) return "sandbox"; // the automatic check points this at a pretend Resend
    const file = fileURLToPath(new URL("../.env.local", import.meta.url));
    return (existsSync(file) && readFileSync(file, "utf8").match(/^\s*RESEND_API_KEY\s*=\s*["']?([^"'\s#]+)/m)?.[1]) || "";
  }
  /** Called for every email Bridge sends. Only sign-in codes for the one address someone turned on leave this computer. */
  async function deliver(m) {
    if (!real || m.to !== real.to || !codeIn(m.subject)) return;
    const at = new Date().toLocaleTimeString("en-US"), say = (text, ok) => real?.log.unshift({ text: `${at}: ${text}`, ok });
    if (real.sent >= REAL_LIMIT) return say(`Not sent. That's the limit of ${REAL_LIMIT}.`, false);
    const key = resendKey(); if (!key) return say("Not sent. RESEND_API_KEY isn't in bridge/.env.local.", false);
    real.sent++;
    try {
      const r = await fetch(process.env.SANDBOX_RESEND_URL || "https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ from: m.from, to: m.to, subject: m.subject, html: m.html, text: m.text }) });
      if (r.ok) say("The email service accepted the code. Check your inbox, then spam.", true); else say(`The email service said no: ${(await r.json().catch(() => ({}))).message ?? r.status}`, false);
    } catch (error) { say(`Couldn't reach the email service: ${error.message}`, false); }
  }

  return {
    deliver,
    /** True if this was one of ours. */
    async handle(req, res, url, read) {
      const at = url.pathname;
      if (req.method === "POST" && ["/as", "/out", "/codes/check", "/codes/real", "/codes/real/off"].includes(at)) {
        if (!ours(req)) { page(res, "", "<h1>Use the buttons on localhost:4010</h1>", 403); return true; }
        const email = (new URLSearchParams(await read(req)).get("email") ?? "").trim().toLowerCase();
        if (at === "/as") await viewAs(res, email);
        if (at === "/out") redirect(res, `${BRIDGE}/signin`, { "set-cookie": "authjs.session-token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" });
        if (at === "/codes/check") { const results = await check(), bad = results.filter((r) => !r.ok).length; codes(res, `<div class="card" role="status"><b>${bad ? `${bad} of ${results.length} checks failed` : `All ${results.length} checks passed`}</b><ul class="checks">${results.map((r) => `<li class="${r.ok ? "good" : "bad"}">${r.ok ? "✓" : "✗"} ${esc(r.text)}</li>`).join("")}</ul></div>`); }
        if (at === "/codes/real/off") { real = null; redirect(res, "/codes"); }
        if (at === "/codes/real") {
          if (!/^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/.test(email) || /\.test$/.test(email) && !process.env.SANDBOX_RESEND_URL) { codes(res, '<p class="bad" role="alert">Enter a real email address.</p>'); return true; }
          real = { to: email, sent: 0, log: [] };
          // Bridge only lets in people it knows, so this address becomes a pretend volunteer.
          if (!rows("People").some((p) => p.fields.Email === email)) { const rid = id("rec"); tables.get("People").set(rid, { id: rid, createdTime: new Date().toISOString(), fields: { "First Name": "Email", "Last Name": "Tester", Email: email, "Latest Role": ["Volunteer"], "Current Roles": ["Volunteer"], Status: "Active" } }); }
          redirect(res, "/codes#real");
        }
        return true;
      }
      if (req.method !== "GET") return false;
      if (at === "/") { people(res); return true; }
      if (at === "/codes") { codes(res); return true; }
      if (at === "/inbox") { page(res, at, `<h1>All test emails</h1><p class="soft">Everything Bridge would have sent.</p>${mail.map((m) => `<div class="card"><p><b>${esc(m.subject)}</b><br><span class="soft">To ${esc(m.to)}</span></p><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(m.text)}</p></div>`).join("") || "<p>Nothing yet.</p>"}`); return true; }
      if (at === "/data") { page(res, at, `<h1>Data</h1><p><a href="/tables.json">Records</a> · <a href="/campaigns.json">Givebutter pages</a> · <a href="/transactions.json">Payments</a> · <a href="/payout">Pay everything out</a></p>`); return true; }
      return false;
    },
  };
}
