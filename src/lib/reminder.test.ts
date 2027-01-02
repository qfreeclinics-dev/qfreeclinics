import { test } from "node:test";
import assert from "node:assert/strict";
import { breakConcerns, pickedOwnTime, reminderDue } from "./reminder.ts";

const t = { status: "waiting", mobile: "9000000001", slot_at: "2026-12-31T20:30:00+05:30", created_at: "2026-12-28T10:00:00+05:30", auto_time: false };
const at = (s: string) => new Date(s).getTime();

test("reminds in the 90 minutes before the booked time", () => {
  assert.equal(reminderDue(t, at("2026-12-31T06:00:00+05:30")), false);
  assert.equal(reminderDue(t, at("2026-12-31T18:59:00+05:30")), false);
  assert.equal(reminderDue(t, at("2026-12-31T19:00:00+05:30")), true);
  assert.equal(reminderDue(t, at("2026-12-31T20:29:00+05:30")), true);
  assert.equal(reminderDue(t, at("2026-12-31T20:30:00+05:30")), false);
});

test("no reminder when booked inside that time, cancelled or without a number; a time given by the system is reminded too", () => {
  const now = at("2026-12-31T20:00:00+05:30");
  assert.equal(reminderDue({ ...t, created_at: "2026-12-31T19:15:00+05:30" }, now), false);
  assert.equal(reminderDue({ ...t, created_at: "2026-12-31T09:00:00+05:30" }, now), true);
  assert.equal(reminderDue({ ...t, auto_time: true }, now), true);
  assert.equal(reminderDue({ ...t, status: "cancelled" }, now), false);
  assert.equal(reminderDue({ ...t, mobile: null }, now), false);
  assert.equal(reminderDue({ ...t, slot_at: null }, now), false);
});

test("only a time the patient picked counts as their own; a far one is not told about a break", () => {
  assert.equal(pickedOwnTime(t), true);
  assert.equal(pickedOwnTime({ ...t, auto_time: true }), false);
  assert.equal(pickedOwnTime({ slot_at: t.slot_at }), false);
  assert.equal(breakConcerns(t, at("2026-12-31T18:00:00+05:30")), false);
  assert.equal(breakConcerns(t, at("2026-12-31T20:00:00+05:30")), true);
  assert.equal(breakConcerns({ ...t, auto_time: true }, at("2026-12-31T18:00:00+05:30")), true);
});
