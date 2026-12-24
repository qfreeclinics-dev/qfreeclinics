import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyAccessToken } from "./msg91.ts";

const jwt = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
const reply = (body: unknown) => async () => new Response(JSON.stringify(body));

test("a login needs MSG91's success and the same number", async (t) => {
  process.env.MSG91_AUTH_KEY = "k";
  const f = t.mock.method(globalThis, "fetch", reply({ type: "success", message: "919000000011" }));
  assert.equal(await verifyAccessToken("9000000011", jwt({})), true);
  assert.equal(await verifyAccessToken("9000000012", jwt({})), false);

  f.mock.mockImplementation(reply({ type: "success", message: "ok" }));
  assert.equal(await verifyAccessToken("9000000011", jwt({ identifier: "919000000011" })), true);
  assert.equal(await verifyAccessToken("9000000011", jwt({})), false);

  f.mock.mockImplementation(reply({ type: "error", message: "919000000011" }));
  assert.equal(await verifyAccessToken("9000000011", jwt({ identifier: "919000000011" })), false);

  delete process.env.MSG91_AUTH_KEY;
  assert.equal(await verifyAccessToken("9000000011", jwt({})), false);
});
