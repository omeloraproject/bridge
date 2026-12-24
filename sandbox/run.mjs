// Start one app against the sandbox:  node sandbox/run.mjs bridge|fundraise|site [build]
// Set SANDBOX_OFFSET to the same number for every command to run a second copy next to the first. 20000 puts Bridge on 23000.
// Every live key from .env.local is replaced first, so a sandbox run can't reach real data, payments or inboxes.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BOX, BRIDGE, FUNDRAISE, PORTS, SITE } from "./ports.mjs";

const apps = { bridge: ["bridge", PORTS.bridge], fundraise: ["fundraise", PORTS.fundraise], site: ["omelora-v2", PORTS.site] };
const [folder, port] = apps[process.argv[2]] ?? (() => { throw new Error("Pick bridge, fundraise or site"); })();
// Bridge is wherever this file is, so a second checkout runs its own code. SANDBOX_FUNDRAISE and SANDBOX_SITE point at other copies of those.
const cwd = process.env[`SANDBOX_${process.argv[2].toUpperCase()}`] || fileURLToPath(new URL(folder === "bridge" ? ".." : `../../${folder}`, import.meta.url));

const db = `postgresql://postgres:postgres@127.0.0.1:${PORTS.db}/postgres?sslmode=disable&pgbouncer=true&connection_limit=1`;
const env = { ...process.env };
for (const file of [".env", ".env.local", ".env.development", ".env.development.local"]) {
  const path = join(cwd, file);
  // Next.js doesn't replace a variable that is already set, so blank ones win over the file.
  if (existsSync(path)) for (const [, key] of readFileSync(path, "utf8").matchAll(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm)) env[key] = "";
}
Object.assign(env, {
  NODE_ENV: process.argv[3] === "build" ? "production" : "development", SANDBOX: "1", CLUBS_ENABLED: "1",
  AIRTABLE_API_URL: BOX + "/v0", AIRTABLE_API_KEY: "sandbox", AIRTABLE_BASE_ID: "appSandbox",
  GIVEBUTTER_API_URL: BOX + "/gb/v1", GIVEBUTTER_API_KEY: "sandbox", GIVEBUTTER_WEBHOOK_SECRET: "sandbox-webhook-secret",
  GIVEBUTTER_CHECKOUT_URL: BOX + "/pay",
  SANDBOX_MAIL_URL: BOX + "/mail", GROUP_CHAT_URL: "https://ig.me/j/SandboxOnly/", RESEND_API_KEY: "",
  DATABASE_URL: db, DATABASE_URL_UNPOOLED: db,
  GOOGLE_CLIENT_ID: "sandbox", GOOGLE_CLIENT_SECRET: "sandbox", GOOGLE_DRIVE_REFRESH_TOKEN: "sandbox", GOOGLE_DRIVE_FOLDER_ID: "root", SANDBOX_GOOGLE_URL: BOX + "/google",
  AUTH_SECRET: "sandbox-only-secret", NEXTAUTH_SECRET: "sandbox-only-secret", NEXTAUTH_URL: `http://localhost:${port}`, AUTH_URL: `http://localhost:${port}`,
  CLUB_ADMIN_EMAILS: "director@example.test", FUNDRAISE_ADMIN_EMAILS: "director@example.test",
  SITE_URL: SITE, BRIDGE_URL: BRIDGE, FUNDRAISE_URL: FUNDRAISE,
  NEXT_PUBLIC_SITE_URL: SITE, NEXT_PUBLIC_BRIDGE_URL: BRIDGE, NEXT_PUBLIC_FUNDRAISE_URL: FUNDRAISE,
  NEXT_TELEMETRY_DISABLED: "1",
});
// "localhost" keeps other people on your Wi-Fi out.
const child = spawn("npx", process.argv[3] === "build" ? ["next", "build"] : ["next", "dev", "-H", "localhost", "-p", String(port)], { cwd, env, stdio: "inherit" });
child.on("exit", code => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
