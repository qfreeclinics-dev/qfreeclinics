import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanRefresh, REFRESH_DEFAULTS } from "./refresh.ts";

test("only the listed refresh times are accepted", () => {
  assert.deepEqual(cleanRefresh(null), REFRESH_DEFAULTS);
  assert.deepEqual(cleanRefresh({ staff: "30", clinic: 10, token: 15 }), { staff: 30, clinic: 10, token: 15 });
  assert.deepEqual(cleanRefresh({ staff: 1, clinic: "x" }), REFRESH_DEFAULTS);
});
