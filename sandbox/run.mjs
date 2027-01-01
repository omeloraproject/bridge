// Start one app against the sandbox:  node sandbox/run.mjs bridge|fundraise|site [build|start]
// Every live key from .env.local is replaced first, so a sandbox run can't reach real data, payments or inboxes.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const mode = process.argv[3] ?? "dev";
const apps = { bridge: ["bridge", 3000], fundraise: ["fundraise", 3100], site: ["omelora-v2", 3200] };
const [folder, port] = apps[process.argv[2]] ?? (() => { throw new Error("Pick bridge, fundraise or site"); })();
const cwd = fileURLToPath(new URL(`../../${folder}`, import.meta.url));

const db = "postgresql://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable&pgbouncer=true&connection_limit=1";
const env = { ...process.env };
for (const file of [".env", ".env.local", ".env.development", ".env.development.local"]) {
  const path = join(cwd, file);
  // Next.js doesn't replace a variable that is already set, so blank ones win over the file.
  if (existsSync(path)) for (const [, key] of readFileSync(path, "utf8").matchAll(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm)) env[key] = "";
}
/** STRIPE=1 uses the pretend Stripe. STRIPE=test uses Stripe's own test mode, with the test key in .env.stripe. Neither can take real money. */
function stripe() {
  if (process.env.STRIPE === "1") return { STRIPE_CHECKOUT: "1", STRIPE_API_URL: "http://localhost:4010/stripe", STRIPE_SECRET_KEY: "sk_test_sandbox", STRIPE_WEBHOOK_SECRET: "sandbox-stripe-secret" };
  if (process.env.STRIPE !== "test") return {};
  const file = fileURLToPath(new URL("../.env.stripe", import.meta.url)), key = existsSync(file) ? readFileSync(file, "utf8").trim() : "";
  if (!/^(sk|rk)_test_\w+$/.test(key)) throw new Error("Put a Stripe test key in .env.stripe. It starts with sk_test_ or rk_test_.");
  return { STRIPE_CHECKOUT: "1", STRIPE_SECRET_KEY: key };
}
Object.assign(env, {
  NODE_ENV: mode === "dev" ? "development" : "production", SANDBOX: "1", CLUBS_ENABLED: "1",
  AIRTABLE_API_URL: "http://localhost:4010/v0", AIRTABLE_UPLOAD_URL: "http://localhost:4010/upload", AIRTABLE_API_KEY: "sandbox", AIRTABLE_BASE_ID: "appSandbox",
  GIVEBUTTER_API_URL: "http://localhost:4010/gb/v1", GIVEBUTTER_API_KEY: "sandbox", GIVEBUTTER_WEBHOOK_SECRET: "sandbox-webhook-secret",
  GIVEBUTTER_CHECKOUT_URL: "http://localhost:4010/pay",
  ...stripe(),
  SANDBOX_MAIL_URL: "http://localhost:4010/mail", GROUP_CHAT_URL: "https://ig.me/j/SandboxOnly/", RESEND_API_KEY: "",
  DATABASE_URL: db, DATABASE_URL_UNPOOLED: db,
  AUTH_SECRET: "sandbox-only-secret", NEXTAUTH_SECRET: "sandbox-only-secret", NEXTAUTH_URL: `http://localhost:${port}`, AUTH_URL: `http://localhost:${port}`,
  CLUB_ADMIN_EMAILS: process.env.SANDBOX_ADMINS ?? "director@example.test", VIEW_AS_VOLUNTEER: "director@example.test=volunteer@example.test", CRON_SECRET: "sandbox-only-cron", CLUB_REMINDERS: "1", FUNDRAISE_ADMIN_EMAILS: "director@example.test",
  SITE_URL: "http://localhost:3200", BRIDGE_URL: "http://localhost:3000", FUNDRAISE_URL: "http://localhost:3100",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3200", NEXT_PUBLIC_BRIDGE_URL: "http://localhost:3000", NEXT_PUBLIC_FUNDRAISE_URL: "http://localhost:3100",
  NEXT_TELEMETRY_DISABLED: "1",
});
// "localhost" keeps other people on your Wi-Fi out.
const child = spawn("npx", mode === "build" ? ["next", "build"] : ["next", mode, "-H", "localhost", "-p", String(port)], { cwd, env, stdio: "inherit" });
child.on("exit", code => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
