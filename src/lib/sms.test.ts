import { test } from "node:test";
import assert from "node:assert/strict";
import { sendSms, type SmsJob } from "./sms.ts";

const job: SmsJob = { mobile: "9000000011", kind: "otp", text: "", vars: { code: "042917" } };
const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });

test("sends the app's own code to Fast2SMS and fails loudly", async (t) => {
  process.env.SMS_API_KEY = "test-key";
  const f = t.mock.method(globalThis, "fetch", reply(200, { return: true }));
  await sendSms(job);
  const [url, init] = f.mock.calls[0].arguments as unknown as [string, RequestInit];
  assert.equal(url, "https://www.fast2sms.com/dev/bulkV2?authorization=test-key&route=otp&variables_values=042917&flash=0&numbers=9000000011");
  assert.equal(init.method, undefined);

  f.mock.mockImplementation(reply(400, { return: false, message: "Invalid Authentication" }));
  await assert.rejects(sendSms(job), /Invalid Authentication/);
  f.mock.mockImplementation(reply(200, { return: false }));
  await assert.rejects(sendSms(job), /Fast2SMS failed/);

  delete process.env.SMS_API_KEY;
  await assert.rejects(sendSms(job), /SMS_NOT_CONFIGURED/);
});

test("alerts go through the DLT route with the values in template order", async (t) => {
  Object.assign(process.env, { SMS_API_KEY: "k", SMS_SENDER_ID: "QFREE", SMS_TEMPLATE_NEAR: "222" });
  const f = t.mock.method(globalThis, "fetch", reply(200, { return: true }));
  await sendSms({ mobile: "9000000011", kind: "near", text: "", vars: { clinic: "A|B", doctor: "Dr A", n: "4", ahead: "5", url: "https://x.in/t/abc" } });
  const [url, init] = f.mock.calls[0].arguments as unknown as [string, RequestInit];
  const q = new URL(url).searchParams;
  assert.equal(q.get("route"), "dlt");
  assert.equal(q.get("message"), "222");
  assert.equal(q.get("variables_values"), "A B|4|Dr A|5|https://x.in/t/abc");
  assert.deepEqual(init.headers, { authorization: "k" });
  await assert.rejects(sendSms({ mobile: "9000000011", kind: "leave", text: "", vars: {} }), /SMS_NOT_CONFIGURED/);
});
