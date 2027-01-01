import test from "node:test";
import assert from "node:assert/strict";
import { pausedOn, pauseKind, setPause, onlineStopped, setOnline } from "./pause.ts";

test("online and walk-in pause separately, only for that day", () => {
  const one = setPause(undefined, "2026-03-02", "online", true);
  const both = setPause(one, "2026-03-02", "walkin", true);
  assert.deepEqual(pausedOn(both, "2026-03-02"), { online: true, walkin: true });
  assert.deepEqual(pausedOn(setPause(both, "2026-03-02", "online", false), "2026-03-02"), { online: false, walkin: true });
  assert.deepEqual(pausedOn(both, "2026-03-03"), { online: false, walkin: false });
  assert.equal(pauseKind("guest"), "online");
  assert.equal(pauseKind("nurse"), "walkin");
});

test("the owner's online switch: whole clinic or one doctor", () => {
  const one = setOnline(undefined, 2, false);
  assert.equal(onlineStopped(one, 2), true);
  assert.equal(onlineStopped(one, 3), false);
  assert.equal(onlineStopped(setOnline(one, null, false), 3), true);
  // opening the clinic again keeps the doctor that was stopped on its own
  assert.equal(onlineStopped(setOnline(setOnline(one, null, false), null, true), 2), true);
  assert.equal(onlineStopped(setOnline(one, 2, true), 2), false);
});
