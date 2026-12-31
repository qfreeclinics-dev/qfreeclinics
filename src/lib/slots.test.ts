import { to12 } from "./time12.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { dayKind, formatHours, isFreeSlot, istParts, slotsFor, validWindowInput, weekdayOf, windowsFor } from "./slots.ts";
import type { DayRow, HourRow } from "./types.ts";

// 2026-01-05 is a Monday (weekday 1)
const hours: HourRow[] = [
  { weekday: 1, start_time: "09:00:00", end_time: "11:00:00" },
  { weekday: 1, start_time: "17:00:00", end_time: "18:00:00" },
];
const NOW = Date.parse("2026-01-04T00:00:00+05:30");

test("weekday and window lookup", () => {
  assert.equal(weekdayOf("2026-01-05"), 1);
  assert.deepEqual(windowsFor("2026-01-05", hours, []), [{ start: 540, end: 660 }, { start: 1020, end: 1080 }]);
  assert.deepEqual(windowsFor("2026-01-06", hours, []), []);
  assert.equal(dayKind("2026-01-06", hours, []), "off");
});

test("slots follow the consult minutes and must fit in the window", () => {
  const s = slotsFor("2026-01-05", 25, windowsFor("2026-01-05", hours, []), [], NOW);
  assert.deepEqual(s.map((x) => x.time), ["09:00", "09:25", "09:50", "10:15", "17:00", "17:25"]); // 10:40+25 > 11:00
  assert.equal(s[0].at, "2026-01-05T09:00:00+05:30");
});

test("booked and past slots are not free", () => {
  const w = windowsFor("2026-01-05", hours, []);
  const booked = ["2026-01-05T03:40:00Z"]; // 09:10 IST
  const s = slotsFor("2026-01-05", 10, w, booked, Date.parse("2026-01-05T09:35:00+05:30"), 0);
  const free = s.filter((x) => x.free).map((x) => x.time);
  assert.ok(!free.includes("09:10"));
  assert.ok(!free.includes("09:30"));
  assert.ok(free.includes("09:40"));
  const lead = slotsFor("2026-01-05", 10, w, [], Date.parse("2026-01-05T09:35:00+05:30"), 15).filter((x) => x.free)[0];
  assert.equal(lead.time, "09:50");
  assert.ok(isFreeSlot(s, "2026-01-05T09:40:00+05:30"));
  assert.ok(!isFreeSlot(s, "2026-01-05T09:10:00+05:30"));
  assert.ok(!isFreeSlot(s, "2026-01-05T09:41:00+05:30")); // not on the grid
});

test("leave wins, custom hours replace the weekly timetable", () => {
  const leave: DayRow[] = [{ day: "2026-01-05", kind: "leave", start_time: null, end_time: null }];
  assert.equal(dayKind("2026-01-05", hours, leave), "leave");
  assert.deepEqual(windowsFor("2026-01-05", hours, leave), []);
  const custom: DayRow[] = [{ day: "2026-01-06", kind: "custom", start_time: "14:00:00", end_time: "15:00:00" }];
  assert.deepEqual(windowsFor("2026-01-06", hours, custom), [{ start: 840, end: 900 }]); // opens a normally-off day
  const c2: DayRow[] = [{ day: "2026-01-05", kind: "custom", start_time: "12:00", end_time: "13:00" }];
  assert.deepEqual(windowsFor("2026-01-05", hours, c2), [{ start: 720, end: 780 }]);
});

test("istParts and input check", () => {
  assert.deepEqual(istParts("2026-01-05T18:35:00Z"), { day: "2026-01-06", time: "00:05" });
  assert.deepEqual(validWindowInput("09:00", "13:30"), { start: "09:00", end: "13:30" });
  assert.equal(validWindowInput("13:00", "09:00"), null);
  assert.equal(validWindowInput("9:00", "10:00"), null);
});

test("weekly timetable as text groups days with the same hours", () => {
  const mk = (weekday: number, a: string, b: string): HourRow => ({ weekday, start_time: a + ":00", end_time: b + ":00" });
  const rows = [1, 2, 3, 4, 5, 6].flatMap((w) => [mk(w, "09:00", "13:00"), mk(w, "17:00", "20:00")]);
  assert.equal(formatHours(rows), "Mon–Sat 9:00 AM–1:00 PM, 5:00 PM–8:00 PM");
  assert.equal(formatHours([...rows, mk(0, "10:00", "12:00")]), "Mon–Sat 9:00 AM–1:00 PM, 5:00 PM–8:00 PM; Sun 10:00 AM–12:00 PM");
  assert.equal(formatHours([mk(1, "09:00", "12:00"), mk(2, "09:00", "12:00"), mk(4, "09:00", "12:00")]), "Mon–Tue 9:00 AM–12:00 PM; Thu 9:00 AM–12:00 PM");
  assert.equal(formatHours([]), "");
});

test("times are shown with AM and PM", () => {
  assert.deepEqual(["00:05", "09:00", "12:00", "17:30:00", "Now"].map(to12), ["12:05 AM", "9:00 AM", "12:00 PM", "5:30 PM", "Now"]);
});
