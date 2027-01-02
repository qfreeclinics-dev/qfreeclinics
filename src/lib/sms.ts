// Every SMS the app sends goes through sendSms(). Keys come from environment variables, never from the code.
//
// Login OTP: Fast2SMS default OTP route (/dev/bulkV2, route=otp). No template of our own is needed;
// the patient receives Fast2SMS's wording, "Your OTP: 123456".
//   SMS_API_KEY = the Fast2SMS API key
// The app makes and checks the code itself (lib/otp.ts).
//
// Alerts by SMS: only "booked" and "near", through Fast2SMS's DLT route. Set SMS_SENDER_ID, SMS_TEMPLATE_BOOKED and
// SMS_TEMPLATE_NEAR (the Message IDs of the DLT-approved templates, wording as in lib/texts.ts) together with SMS_API_KEY.

export type SmsKind = "otp" | "booked" | "near" | "called" | "leave" | "break" | "resume" | "closed" | "finished" | "reminder" | "cancelled" | "self_cancelled";

export interface SmsJob {
  mobile: string;
  kind: SmsKind;
  /** The full text, in case your provider takes free text. */
  text: string;
  /** The values in the text, in case your provider takes a template id plus variables. */
  vars: Record<string, string>;
}

/** The values of each template, in the order they appear in its wording. */
const DLT: Partial<Record<SmsKind, { env: string; vars: string[] }>> = {
  booked: { env: "SMS_TEMPLATE_BOOKED", vars: ["clinic", "doctor", "when", "n", "url"] },
  near: { env: "SMS_TEMPLATE_NEAR", vars: ["clinic", "n", "doctor", "ahead", "url"] },
};

/** Alert SMS is off (only the login OTP is sent) unless SMS_ALERTS=on and the key, the sender id and both templates are set. */
export function smsConfigured(): boolean {
  const e = process.env;
  return Boolean(e.SMS_ALERTS === "on" && e.SMS_API_KEY && e.SMS_SENDER_ID && e.SMS_TEMPLATE_BOOKED && e.SMS_TEMPLATE_NEAR);
}

async function sendDlt(job: SmsJob): Promise<void> {
  const tpl = DLT[job.kind];
  const key = process.env.SMS_API_KEY;
  const sender = process.env.SMS_SENDER_ID;
  const id = tpl && process.env[tpl.env];
  if (!tpl || !key || !sender || !id) throw new Error(`SMS_NOT_CONFIGURED: ${job.kind}`);
  // "|" separates the values, and DLT allows about 30 characters in a name
  const values = tpl.vars.map((v) => {
    const x = (job.vars[v] ?? "").replace(/\|/g, " ");
    return v === "url" ? x : x.slice(0, 30);
  });
  const query = new URLSearchParams({ route: "dlt", sender_id: sender, message: id, variables_values: values.join("|"), numbers: job.mobile });
  await check(await fetch(`https://www.fast2sms.com/dev/bulkV2?${query}`, { headers: { authorization: key }, signal: AbortSignal.timeout(10000) }));
}

// Fast2SMS reports failures as {"return": false, "message": "..."}.
async function check(res: Response): Promise<void> {
  const body = (await res.json().catch(() => null)) as { return?: boolean; message?: unknown } | null;
  if (!res.ok || body?.return !== true) throw new Error(`Fast2SMS failed ${res.status}: ${String(body?.message ?? "")}`);
}

export async function sendSms(job: SmsJob): Promise<void> {
  if (job.kind !== "otp") return sendDlt(job);
  const key = process.env.SMS_API_KEY;
  if (!key) throw new Error("SMS_NOT_CONFIGURED: set SMS_API_KEY");

  // Never log this URL: it carries the API key.
  const query = new URLSearchParams({ authorization: key, route: "otp", variables_values: job.vars.code, flash: "0", numbers: job.mobile });
  const res = await fetch(`https://www.fast2sms.com/dev/bulkV2?${query}`, {
    signal: AbortSignal.timeout(10000),
  });
  await check(res);
}
