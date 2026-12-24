#!/usr/bin/env node
// Adds the one Airtable field needed to record leading a club in People History: a "Team" link.
// Additive only. Nothing is renamed, moved or deleted, and no records change.
//   node scripts/setup-club-fields.mjs           shows what would change
//   node scripts/setup-club-fields.mjs --apply   saves a copy of the table's setup in .migration-backups/, then adds the field
// Then set LEADER_STINTS=1. Airtable adds the "Team Leader" role by itself the first time a stint uses it.
// To undo: unset LEADER_STINTS, then delete the Team field in Airtable.
import dotenv from "dotenv";
import { mkdir, writeFile } from "node:fs/promises";

dotenv.config({ path: ".env.local", quiet: true });
const apply = process.argv.includes("--apply");
if (process.argv.slice(2).some((a) => a !== "--apply")) throw new Error("Only --apply is supported");
const { AIRTABLE_BASE_ID: base, AIRTABLE_API_KEY: token } = process.env;
if (!base || !token) throw new Error("Airtable settings are missing");
const api = `${process.env.AIRTABLE_API_URL || "https://api.airtable.com/v0"}/meta/bases/${base}/tables`;
async function request(path = "", body) {
  const r = await fetch(api + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`Airtable said ${r.status}`);
  return r.json();
}
const { tables } = await request();
const table = (name) => tables.find((t) => t.name === name) ?? (() => { throw new Error(`There's no ${name} table`); })();
const history = table("People History"), teams = table("Teams"), existing = history.fields.find((f) => f.name === "Team");
if (existing) {
  const right = existing.type === "multipleRecordLinks" && existing.options?.linkedTableId === teams.id;
  if (!right) throw new Error("People History already has a Team field, but it doesn't link to Teams. Nothing was changed.");
  console.log("Already set up. Nothing to do.");
} else if (!apply) {
  console.log('Would add "Team" to People History, linked to Teams. Run again with --apply to add it.');
} else {
  await mkdir(".migration-backups", { recursive: true });
  const file = `.migration-backups/people-history-setup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  await writeFile(file, JSON.stringify({ history, teams }, null, 2));
  await request(`/${history.id}/fields`, { name: "Team", type: "multipleRecordLinks", options: { linkedTableId: teams.id } });
  console.log(`Added. The setup from before is in ${file}.`);
}
