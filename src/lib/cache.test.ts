import { test } from "node:test";
import assert from "node:assert/strict";
import { cached } from "./cache.ts";

test("one load per period, shared, and failures are not kept", async () => {
  let n = 0;
  const load = async () => ++n;
  const [a, b] = await Promise.all([cached("k", 5000, load, 1000), cached("k", 5000, load, 1001)]);
  assert.deepEqual([a, b, n], [1, 1, 1]);
  assert.equal(await cached("k", 5000, load, 5999), 1);
  assert.equal(await cached("k", 5000, load, 6000), 2);
  assert.equal(await cached("other", 5000, load, 6000), 3);

  await assert.rejects(cached("bad", 5000, async () => Promise.reject(new Error("db down")), 0));
  assert.equal(await cached("bad", 5000, load, 1), 4);
});
