import assert from "node:assert/strict";
import test from "node:test";
import { breakActive, breakMinutesLeft, planBreak, todayAt } from "./brk.ts";

const now = Date.parse("2026-12-23T11:00:00+05:30");

test("todayAt reads HH:MM in Indian time", () => {
  assert.equal(todayAt("11:20", now), Date.parse("2026-12-23T11:20:00+05:30"));
  assert.equal(todayAt("24:00", now), null);
  assert.equal(todayAt("9:5", now), null);
  assert.equal(todayAt(5, now), null);
});

test("planBreak: from empty means now, past start moves to now", () => {
  const a = planBreak("", "11:20", now);
  assert.deepEqual(a, { from: new Date(now).toISOString(), until: new Date(now + 20 * 60000).toISOString(), minutes: 20 });
  assert.equal(planBreak("10:00", "11:30", now)?.minutes, 30);
  assert.equal(planBreak("11:10", "11:25", now)?.minutes, 15);
});

test("planBreak refuses wrong times", () => {
  assert.equal(planBreak("", "10:50", now), null); // ends before now
  assert.equal(planBreak("11:30", "11:20", now), null); // ends before it starts
  assert.equal(planBreak("", "11:00", now), null); // zero length
  assert.equal(planBreak("", "15:30", now), null); // longer than 4 hours
  assert.equal(planBreak("", "nope", now), null);
  assert.equal(planBreak("11:10", "", now), null);
});

test("planBreak keeps to today (late evening)", () => {
  const late = Date.parse("2026-12-23T23:30:00+05:30");
  assert.equal(planBreak("", "23:50", late)?.minutes, 20);
  assert.equal(planBreak("", "00:10", late), null); // would be tomorrow: "00:10" today is already past
});

test("breakMinutesLeft counts a running and a planned break, not a finished one", () => {
  const run = { break_from: new Date(now - 5 * 60000).toISOString(), break_until: new Date(now + 15 * 60000).toISOString() };
  assert.equal(breakMinutesLeft(run, now), 15);
  assert.equal(breakActive(run, now), true);
  const plan = { break_from: new Date(now + 10 * 60000).toISOString(), break_until: new Date(now + 30 * 60000).toISOString() };
  assert.equal(breakMinutesLeft(plan, now), 20);
  assert.equal(breakActive(plan, now), false);
  const over = { break_from: new Date(now - 30 * 60000).toISOString(), break_until: new Date(now - 1000).toISOString() };
  assert.equal(breakMinutesLeft(over, now), 0);
  assert.equal(breakActive(over, now), false);
  assert.equal(breakMinutesLeft({ break_from: null, break_until: null }, now), 0);
});
