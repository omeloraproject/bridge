import assert from "node:assert/strict";
import { test } from "node:test";
import { emailsIn, namesTogether, turnOf } from "../src/lib/volunteerShare.ts";

const application = (number?: number, id = "recA") => ({ id, fields: { "Application ID": number } });

test("Volunteer Directors take turns, and the answer never changes", () => {
  assert.deepEqual([10, 11, 12, 13].map((n) => turnOf(application(n), ["Ana", "Ben"])), ["Ana", "Ben", "Ana", "Ben"]);
  assert.equal(turnOf(application(11), ["Ana"]), "Ana");
  assert.equal(turnOf(application(11), []), null);
  // Without a number, its id decides.
  assert.equal(turnOf(application(undefined, "recB"), ["Ana", "Ben"]), turnOf(application(undefined, "recB"), ["Ana", "Ben"]));
  assert.ok(turnOf(application(undefined), ["Ana", "Ben"]));
});

test("several emails can be typed at once", () => {
  assert.deepEqual(emailsIn(" Ana@example.test, ben@example.test;ana@example.test "), ["ana@example.test", "ben@example.test"]);
  assert.deepEqual(emailsIn("  "), []);
});

test("names read as a sentence", () => {
  assert.equal(namesTogether(["Ana"]), "Ana");
  assert.equal(namesTogether(["Ana", "Ben", "Cam"]), "Ana, Ben and Cam");
});
