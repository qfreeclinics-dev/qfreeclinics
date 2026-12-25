import test from "node:test";
import assert from "node:assert/strict";
import { createSession, readSession } from "./session.ts";

test("session round trip", async () => {
  const t = await createSession("9876543210", "Ravi");
  assert.deepEqual(await readSession(t), { mobile: "9876543210", name: "Ravi" });
});

test("tampered or expired sessions are refused", async () => {
  const t = await createSession("9876543210");
  const [body, sig] = t.split(".");
  assert.equal(await readSession(body + "x." + sig), null);
  assert.equal(await readSession(body + "." + sig.slice(0, -2) + "AA"), null);
  assert.equal(await readSession(null), null);
  const old = await createSession("9876543210", null, Date.now() - 40 * 86400000);
  assert.equal(await readSession(old), null);
});

test("a session for a non-Indian-mobile value is refused", async () => {
  const t = await createSession("1234567890");
  assert.equal(await readSession(t), null);
});

test("a login from a clinic's page remembers that clinic", async () => {
  const t = await createSession("9876543210", null, Date.now(), 7);
  assert.deepEqual(await readSession(t), { mobile: "9876543210", name: null, clinicId: 7 });
});
