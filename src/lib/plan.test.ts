import assert from "node:assert/strict";
import test from "node:test";
import { checkDates, clinicState, daysLeft, isLive, summarize } from "./plan.ts";

const base = { status: "active" as const, plan: "paid" as const, valid_from: null, valid_till: null, deleted_at: null, billing_type: "standard" as const };
const today = "2026-12-23";

test("clinicState picks the first matching state", () => {
  assert.equal(clinicState(base, today), "active");
  assert.equal(clinicState({ ...base, plan: "demo", valid_from: "2026-12-20", valid_till: "2026-12-30" }, today), "demo");
  assert.equal(clinicState({ ...base, valid_till: "2026-12-22" }, today), "expired");
  assert.equal(clinicState({ ...base, valid_till: "2026-12-23" }, today), "active"); // the last day still works
  assert.equal(clinicState({ ...base, plan: "demo", valid_from: "2026-12-24", valid_till: "2026-12-31" }, today), "notstarted");
  assert.equal(clinicState({ ...base, status: "suspended" }, today), "hold");
  assert.equal(clinicState({ ...base, status: "pending" }, today), "pending");
  assert.equal(clinicState({ ...base, status: "suspended", deleted_at: "2026-12-01T00:00:00Z" }, today), "deleted"); // deleted beats hold
  assert.equal(clinicState({ ...base, status: "suspended", valid_till: "2026-01-01" }, today), "hold"); // hold beats expired
});

test("isLive is true only for active and demo", () => {
  assert.equal(isLive(base, today), true);
  assert.equal(isLive({ ...base, plan: "demo", valid_from: "2026-12-01", valid_till: "2026-12-30" }, today), true);
  assert.equal(isLive({ ...base, status: "suspended" }, today), false);
  assert.equal(isLive({ ...base, valid_till: "2026-12-01" }, today), false);
  assert.equal(isLive({ ...base, valid_from: "2027-01-01" }, today), false);
});

test("a paid clinic without a subscription takes no bookings; a demo needs none", () => {
  assert.equal(clinicState({ ...base, billing_type: null }, today), "nosub");
  assert.equal(isLive({ ...base, billing_type: null }, today), false);
  assert.equal(isLive({ ...base, billing_type: null, plan: "demo", valid_from: "2026-12-01", valid_till: "2026-12-30" }, today), true);
  assert.equal(isLive({ ...base, billing_type: "per_token" }, today), true);
});

test("daysLeft", () => {
  assert.equal(daysLeft({ valid_till: null }, today), null);
  assert.equal(daysLeft({ valid_till: "2026-12-23" }, today), 0);
  assert.equal(daysLeft({ valid_till: "2026-12-30" }, today), 7);
  assert.equal(daysLeft({ valid_till: "2026-12-20" }, today), -3);
});

test("summarize counts every state and the ones ending soon; total skips deleted", () => {
  const s = summarize(
    [
      base,
      { ...base, valid_till: "2026-12-28" }, // ends in 5 days
      { ...base, plan: "demo", valid_from: "2026-12-20", valid_till: "2027-01-20" },
      { ...base, status: "suspended" },
      { ...base, valid_till: "2026-11-01" },
      { ...base, deleted_at: "2026-12-01T00:00:00Z" },
    ],
    today,
  );
  assert.deepEqual(s, { total: 5, active: 2, demo: 1, hold: 1, expired: 1, nosub: 0, notstarted: 0, pending: 0, deleted: 1, endingSoon: 1 });
});

test("checkDates", () => {
  assert.equal(checkDates("demo", "2026-12-23", "2026-12-30"), "ok");
  assert.equal(checkDates("demo", null, "2026-12-30"), "NEED_DEMO_DATES");
  assert.equal(checkDates("demo", "2026-12-30", "2026-12-23"), "BAD_DATES");
  assert.equal(checkDates("paid", null, null), "ok");
  assert.equal(checkDates("paid", "2026-12-23", null), "ok");
  assert.equal(checkDates("paid", "2027-01-05", "2026-12-23"), "BAD_DATES");
});
