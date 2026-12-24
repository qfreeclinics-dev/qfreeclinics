import test from "node:test";
import assert from "node:assert/strict";
import { pollMs } from "./poll.ts";

test("far from the front the phone asks rarely, near the front often", () => {
  const w = (ahead: number | null, extra = {}) => ({ status: "waiting" as const, isToday: true, ahead, ...extra });
  assert.equal(pollMs(null), 8000);
  assert.equal(pollMs(w(40)), 30000);
  assert.equal(pollMs(w(20)), 30000);
  assert.equal(pollMs(w(10)), 15000);
  assert.equal(pollMs(w(4)), 8000);
  assert.equal(pollMs(w(1)), 5000);
  assert.equal(pollMs(w(0)), 5000);
  assert.equal(pollMs(w(null)), 8000);
});

test("finished, cancelled or future tokens barely poll", () => {
  assert.equal(pollMs({ status: "done", isToday: true, ahead: null }), 60000);
  assert.equal(pollMs({ status: "cancelled", isToday: true, ahead: null }), 60000);
  assert.equal(pollMs({ status: "waiting", isToday: false, ahead: null }), 60000);
});
