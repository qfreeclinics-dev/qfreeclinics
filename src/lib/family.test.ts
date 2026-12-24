import assert from "node:assert/strict";
import { test } from "node:test";
import { canAddFamily, FAMILY_LIMIT } from "./family.ts";

test("another family member may book on the same number", () => {
  assert.equal(canAddFamily(["Ravi"], "Lakshmi"), true);
});

test("the same person may not book twice", () => {
  assert.equal(canAddFamily(["Ravi Kumar"], "ravi  kumar."), false);
});

test("one number has a limit", () => {
  assert.equal(canAddFamily(Array.from({ length: FAMILY_LIMIT }, (_, i) => "P" + i), "New"), false);
});
