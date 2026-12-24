// Every SMS the app sends goes through sendSms(). Keys come from environment variables, never from the code.
//
// Login OTP: Fast2SMS default OTP route (/dev/bulkV2, route=otp). No template of our own is needed;
// the patient receives Fast2SMS's wording, "Your OTP: 123456".
//   SMS_API_KEY = the Fast2SMS API key
// With your own DLT template, set both of these too and the DLT route (route=dlt) is used instead:
//   SMS_SENDER_ID    = DLT approved sender id (3 to 6 letters)
//   SMS_TEMPLATE_OTP = the Message ID from Fast2SMS DLT Manager; the template has one {#var#}, the code
// The app makes and checks the code itself (lib/otp.ts).
//
// Alerts (booked, near, called, ...) are NOT connected yet: they need DLT templates and Fast2SMS's DLT SMS route.
// Patients still get them in the app and by push.

export type SmsKind = "otp" | "booked" | "near" | "called" | "leave" | "break" | "resume" | "closed" | "finished";

export interface SmsJob {
  mobile: string;
  kind: SmsKind;
  /** The full text, in case your provider takes free text. */
  text: string;
  /** The values in the text, in case your provider takes a template id plus variables. */
  vars: Record<string, string>;
}

/** Alerts are sent by SMS only when this is true. Keep it false until the alert templates are connected below. */
export function smsConfigured(): boolean {
  return false;
}

export async function sendSms(job: SmsJob): Promise<void> {
  if (job.kind !== "otp") throw new Error("SMS_NOT_CONFIGURED: alert SMS is not connected yet");
  const key = process.env.SMS_API_KEY;
  if (!key) throw new Error("SMS_NOT_CONFIGURED: set SMS_API_KEY");

  // Never log this URL: it carries the API key.
  const sender = process.env.SMS_SENDER_ID;
  const messageId = process.env.SMS_TEMPLATE_OTP;
  const route: Record<string, string> = sender && messageId ? { route: "dlt", sender_id: sender, message: messageId } : { route: "otp" };
  const query = new URLSearchParams({ authorization: key, ...route, variables_values: job.vars.code, flash: "0", numbers: job.mobile });
  const res = await fetch(`https://www.fast2sms.com/dev/bulkV2?${query}`, {
    signal: AbortSignal.timeout(10000),
  });
  // Fast2SMS reports failures as {"return": false, "message": "..."}.
  const body = (await res.json().catch(() => null)) as { return?: boolean; message?: unknown } | null;
  if (!res.ok || body?.return !== true) throw new Error(`Fast2SMS failed ${res.status}: ${String(body?.message ?? "")}`);
}
