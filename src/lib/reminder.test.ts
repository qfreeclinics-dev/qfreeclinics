import { test } from "node:test";
import assert from "node:assert/strict";
import { reminderDue } from "./reminder.ts";

const t = { status: "waiting", mobile: "9000000001", slot_at: "2026-12-31T17:00:00+05:30", created_at: "2026-12-28T10:00:00+05:30" };
const at = (s: string) => new Date(s).getTime();

test("reminds from 5 hours before the slot until the slot", () => {
  assert.equal(reminderDue(t, at("2026-12-31T11:59:00+05:30")), false);
  assert.equal(reminderDue(t, at("2026-12-31T12:00:00+05:30")), true);
  assert.equal(reminderDue(t, at("2026-12-31T17:00:00+05:30")), false);
});

test("no reminder for a same-day, very late, cancelled or numberless booking", () => {
  const now = at("2026-12-31T13:00:00+05:30");
  assert.equal(reminderDue({ ...t, created_at: "2026-12-31T08:00:00+05:30" }, now), false);
  assert.equal(reminderDue({ ...t, slot_at: "2026-12-31T04:00:00+05:30", created_at: "2026-12-30T23:30:00+05:30" }, at("2026-12-31T01:00:00+05:30")), false);
  assert.equal(reminderDue({ ...t, status: "cancelled" }, now), false);
  assert.equal(reminderDue({ ...t, mobile: null }, now), false);
});
