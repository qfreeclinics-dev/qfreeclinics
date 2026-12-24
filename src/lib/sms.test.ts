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

  process.env.SMS_SENDER_ID = "QFREEC";
  process.env.SMS_TEMPLATE_OTP = "111111";
  await sendSms(job);
  const dlt = new URL(String(f.mock.calls[1].arguments[0])).searchParams;
  assert.equal(dlt.get("route"), "dlt");
  assert.equal(dlt.get("sender_id"), "QFREEC");
  assert.equal(dlt.get("message"), "111111");
  assert.equal(dlt.get("variables_values"), "042917");

  f.mock.mockImplementation(reply(400, { return: false, message: "Invalid Authentication" }));
  await assert.rejects(sendSms(job), /Invalid Authentication/);
  f.mock.mockImplementation(reply(200, { return: false }));
  await assert.rejects(sendSms(job), /Fast2SMS failed/);

  delete process.env.SMS_API_KEY;
  await assert.rejects(sendSms(job), /SMS_NOT_CONFIGURED/);
});
