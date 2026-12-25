import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTv, TV_DEFAULTS } from "./tv.ts";

test("the TV is off unless switched on, and only the listed times are accepted", () => {
  assert.deepEqual(cleanTv(null), TV_DEFAULTS);
  assert.deepEqual(cleanTv({ on: true, sec: "10" }), { on: true, sec: 10 });
  assert.deepEqual(cleanTv({ on: "yes", sec: 1 }), TV_DEFAULTS);
});
