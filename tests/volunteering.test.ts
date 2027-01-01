import assert from "node:assert/strict";
import { test } from "node:test";
import { isPastDue } from "../src/lib/activityDates.ts";
import { withNewOptions } from "../src/lib/airtable/selectOptions.ts";
import { canReviewApplication } from "../src/lib/reviewAssignee.ts";

const at = (iso: string) => Date.parse(iso);

test("an activity stays open for its whole due date, everywhere", () => {
  assert.equal(isPastDue("2026-12-24", at("2026-12-24T23:59:00Z")), false);
  assert.equal(isPastDue("2026-12-24", at("2026-12-25T11:59:00Z")), false); // still the 24th at UTC-12
  assert.equal(isPastDue("2026-12-24", at("2026-12-25T12:00:00Z")), true);
});

test("no due date, or one we can't read, never closes an activity", () => {
  for (const value of [undefined, null, "", "soon", 20261224]) assert.equal(isPastDue(value, at("2030-01-01T00:00:00Z")), false);
});

test("directors review their own applications, and the Executive Director can review any", () => {
  const track = { email: "a@example.test", personId: "recA" }, executive = { email: "e@example.test", personId: "recE", seesAll: true };
  assert.equal(canReviewApplication(["recA"], track), true);
  assert.equal(canReviewApplication(["recB"], track), false);
  assert.equal(canReviewApplication([], track), false);
  for (const assignees of [["recA"], ["recB"], []]) assert.equal(canReviewApplication(assignees, executive), true);
});

test("the first volunteer from a country keeps their country, school and track", async () => {
  const refused = new Error("Airtable People History create failed (422): INVALID_MULTIPLE_CHOICE_OPTIONS");
  const fields = { Track: ["Education"], Country: "Kosovo", School: "A School" };

  const saved = await withNewOptions(["Track", "Country"], fields, async (kept, options) => { if (!options?.typecast) throw refused; return kept; });
  assert.deepEqual(saved, fields);

  // If Airtable won't add the option either, the record and the school are still saved.
  const without = await withNewOptions(["Track", "Country"], fields, async (kept) => { if ("Country" in kept) throw refused; return kept; });
  assert.deepEqual(without, { School: "A School" });

  // Any other failure is passed on, without a second try that could save the record twice.
  let tries = 0;
  await assert.rejects(withNewOptions(["Country"], fields, async () => { tries++; throw new Error("timed out"); }), /timed out/);
  assert.equal(tries, 1);
});
