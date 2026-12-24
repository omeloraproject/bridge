import assert from "node:assert/strict";
import { test } from "node:test";
import { isPastDue } from "../src/lib/activityDates.ts";

const at = (iso: string) => Date.parse(iso);

test("an activity stays open for its whole due date, everywhere", () => {
  assert.equal(isPastDue("2026-12-24", at("2026-12-24T23:59:00Z")), false);
  assert.equal(isPastDue("2026-12-24", at("2026-12-25T11:59:00Z")), false); // still the 24th at UTC-12
  assert.equal(isPastDue("2026-12-24", at("2026-12-25T12:00:00Z")), true);
});

test("no due date, or one we can't read, never closes an activity", () => {
  for (const value of [undefined, null, "", "soon", 20261224]) assert.equal(isPastDue(value, at("2030-01-01T00:00:00Z")), false);
});
