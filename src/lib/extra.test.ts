import { test } from "node:test";
import assert from "node:assert/strict";
import { duration } from "./duration.ts";
import { extraCount, extraWindows, planExtra } from "./extra.ts";
import { slotsFor } from "./slots.ts";

test("long waits read as hours and days", () => {
  assert.deepEqual([0, 59, 60, 80, 1440, 3060].map(duration), ["0 min", "59 min", "1 hr", "1 hr 20 min", "1 day", "2 days 3 hr"]);
});

test("extra tokens start after the day and keep their own gap", () => {
  const day = "2030-01-07";
  const windows = [{ start: 600, end: 660 }];
  const x = planExtra(day, windows, 620, 3, 7)!;
  assert.deepEqual(x, { day, from: "11:00", count: 3, step: 7 });
  const all = [...windows, ...extraWindows([x], day)];
  assert.deepEqual(slotsFor(day, 20, all, [], 0).map((s) => s.time), ["10:00", "10:20", "10:40", "11:00", "11:07", "11:14"]);
  assert.equal(extraCount([x, { ...x, day: "2030-01-08" }], day), 3);
  assert.equal(planExtra(day, windows, 723, 2, 10)!.from, "12:05"); // the day is already over
  assert.equal(planExtra(day, windows, 1420, 5, 10), null);
});
