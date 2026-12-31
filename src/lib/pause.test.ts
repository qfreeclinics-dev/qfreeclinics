import test from "node:test";
import assert from "node:assert/strict";
import { pausedOn, pauseKind, setPause } from "./pause.ts";

test("online and walk-in pause separately, only for that day", () => {
  const one = setPause(undefined, "2026-03-02", "online", true);
  const both = setPause(one, "2026-03-02", "walkin", true);
  assert.deepEqual(pausedOn(both, "2026-03-02"), { online: true, walkin: true });
  assert.deepEqual(pausedOn(setPause(both, "2026-03-02", "online", false), "2026-03-02"), { online: false, walkin: true });
  assert.deepEqual(pausedOn(both, "2026-03-03"), { online: false, walkin: false });
  assert.equal(pauseKind("guest"), "online");
  assert.equal(pauseKind("nurse"), "walkin");
});
