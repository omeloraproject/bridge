import assert from "node:assert/strict";
import { test } from "node:test";
import { canEndRole, isLeaderRole, roleNow } from "../src/lib/roles.ts";

test("a newer volunteer entry doesn't replace a director role", () => {
  assert.equal(roleNow("Volunteer", ["Track Director", "Volunteer"]), "Track Director");
  assert.equal(roleNow("Team Leader", ["Team Leader", "Executive Director"]), "Executive Director");
  assert.equal(roleNow("Volunteer", ["Chapter Director", "Executive Director"]), "Executive Director");
});

test("a director role that has ended, or has no start date, gives no access", () => {
  assert.equal(roleNow("Track Director", []), "Volunteer");
  assert.equal(roleNow("Executive Director", ["Volunteer"]), "Volunteer");
  assert.equal(isLeaderRole(roleNow("Chapter Director", [])), false);
});

test("everyone else keeps their latest role, and leading a club gives the least access", () => {
  assert.equal(roleNow("Ambassador", ["Ambassador"]), "Ambassador");
  assert.equal(roleNow("Team Leader", ["Team Leader"]), "Volunteer");
  assert.equal(roleNow(null, []), null);
});

test("who can end a role", () => {
  const entry = { personId: "recB", role: "Volunteer", ended: false }, exec = { personId: "recA", role: "Executive Director" }, track = { personId: "recA", role: "Track Director" };
  assert.equal(canEndRole(track, entry), true);
  assert.equal(canEndRole(track, { ...entry, role: "Chapter Director" }), false);
  assert.equal(canEndRole(exec, { ...entry, role: "Track Director" }), true);
  assert.equal(canEndRole(exec, { ...entry, personId: "recA" }), false);
  assert.equal(canEndRole(exec, { ...entry, ended: true }), false);
  assert.equal(canEndRole({ personId: "recA", role: "Chapter Director" }, entry), false);
  assert.equal(canEndRole(exec, { ...entry, role: "Team Leader" }), false);
});
