import assert from "node:assert/strict";
import test from "node:test";
import { bookingWindow, cleanLeaveDays, cleanReason, dayRuns, futureDays, takenLeaveDays } from "./leave.ts";

const today = "2026-12-23";

test("cleanLeaveDays sorts, removes repeats and checks the range", () => {
  assert.deepEqual(cleanLeaveDays(["2026-12-26", "2026-12-24", "2026-12-24"], today), ["2026-12-24", "2026-12-26"]);
  assert.equal(cleanLeaveDays([], today), null);
  assert.equal(cleanLeaveDays(["2026-12-22"], today), null); // past
  assert.equal(cleanLeaveDays(["2027-06-01"], today), null); // more than 120 days
  assert.equal(cleanLeaveDays(["2026-13-40"], today), null);
  assert.equal(cleanLeaveDays("2026-12-24", today), null);
  assert.deepEqual(cleanLeaveDays([today], today), [today]);
  const many = Array.from({ length: 32 }, (_, i) => `2027-01-${String(i + 1).padStart(2, "0")}`);
  assert.equal(cleanLeaveDays(many, today), null);
});

test("cleanReason trims, strips tags and caps the length", () => {
  assert.equal(cleanReason("  Family <b>function</b> "), "Family bfunction/b");
  assert.equal(cleanReason("   "), null);
  assert.equal(cleanReason(5), null);
  assert.equal(cleanReason("x".repeat(300))?.length, 120);
});

test("takenLeaveDays counts pending and approved only", () => {
  const s = takenLeaveDays([
    { status: "pending", days: ["2026-12-24"] },
    { status: "approved", days: ["2026-12-25"] },
    { status: "rejected", days: ["2026-12-26"] },
    { status: "cancelled", days: ["2026-12-27"] },
  ]);
  assert.deepEqual([...s].sort(), ["2026-12-24", "2026-12-25"]);
});

test("dayRuns groups consecutive days, also across a month end", () => {
  assert.deepEqual(dayRuns(["2026-12-31", "2026-12-30", "2027-01-01", "2027-01-05"]), [["2026-12-30", "2026-12-31", "2027-01-01"], ["2027-01-05"]]);
  assert.deepEqual(dayRuns([]), []);
});

test("futureDays keeps today and later; bookingWindow falls back to 14", () => {
  assert.deepEqual(futureDays(["2026-12-22", "2026-12-23", "2026-12-30"], today), ["2026-12-23", "2026-12-30"]);
  assert.equal(bookingWindow(7), 7);
  assert.equal(bookingWindow(0), 0);
  assert.equal(bookingWindow(99), 14);
  assert.equal(bookingWindow(undefined), 14);
});
