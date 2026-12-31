import { test } from "node:test";
import assert from "node:assert/strict";
import { duration } from "./duration.ts";
import { extraCount, extraWindows, planExtra } from "./extra.ts";
import { slotsFor } from "./slots.ts";

test("long waits read as hours and days", () => {
  assert.deepEqual([0, 59, 60, 80, 1440, 3060].map(duration), ["0 min", "59 min", "1 hr", "1 hr 20 min", "1 day", "2 days 3 hr"]);
});

test("extra tokens carry on after the last token, never in between", () => {
  const day = "2030-01-07";
  const windows = [{ start: 960, end: 1140 }]; // 16:00 to 19:00, all of it booked
  const taken = slotsFor(day, 10, windows, [], 0).map((_, i) => 960 + i * 10); // last one 18:50
  const x = planExtra(day, windows, taken, 960, 3, 10)!;
  assert.deepEqual(x.map((b) => b.from), ["19:00", "19:10", "19:20"]);
  assert.equal(extraCount(x, day), 3);
  assert.equal(slotsFor(day, 10, [...windows, ...extraWindows(x, day)], [], 0).length, 21);
  assert.deepEqual(planExtra(day, [], [], 723, 2, 10)!.map((b) => b.from), ["12:10", "12:20"]);
  assert.equal(planExtra(day, windows, [], 1420, 5, 10), null);
});
