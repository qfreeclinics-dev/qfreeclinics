import test from "node:test";
import assert from "node:assert/strict";
import { planJoin, type JoinInput } from "./joinQueue.ts";

const DAY = "2026-03-02";
const at = (t: string) => new Date(`${DAY}T${t}:00+05:30`).getTime();
const iso = (t: string) => new Date(at(t)).toISOString();
const base: JoinInput = { day: DAY, windows: [{ start: 600, end: 780 }, { start: 1020, end: 1200 }], consult: 10, bookedAt: [], waitingTs: [], serving: false, avg: 10, nowMs: at("10:30"), leadMin: 5 };

test("gets the first free slot, skipping booked ones", () => {
  const p = planJoin({ ...base, bookedAt: [iso("10:40"), iso("10:50")] });
  assert.equal(p?.from, iso("11:00"));
  assert.equal(p?.eta, iso("11:00"));
});

test("at the desk a slot that has just started may be given", () => {
  assert.equal(planJoin({ ...base, nowMs: at("10:34"), leadMin: -9 })?.from, iso("10:30"));
});

test("before the session and between sessions the slot is at the next start", () => {
  assert.equal(planJoin({ ...base, nowMs: at("07:00") })?.from, iso("10:00"));
  assert.equal(planJoin({ ...base, nowMs: at("14:00") })?.from, iso("17:00"));
});

test("when the doctor is behind, the expected time is later than the slot", () => {
  const p = planJoin({ ...base, waitingTs: [iso("10:00"), iso("10:10"), iso("10:20")], serving: true, bookedAt: [iso("10:00"), iso("10:10"), iso("10:20")] });
  assert.equal(p?.from, iso("10:40"));
  assert.equal(p?.ahead, 3);
  assert.equal(p?.eta, iso("11:05"));
});

test("no slot inside a short break", () => {
  assert.equal(planJoin({ ...base, brk: { from: at("10:35"), until: at("11:05") } })?.from, iso("11:10"));
});

test("nothing when the day is over or there is no timetable", () => {
  assert.equal(planJoin({ ...base, nowMs: at("20:00") }), null);
  assert.equal(planJoin({ ...base, windows: [] }), null);
});
