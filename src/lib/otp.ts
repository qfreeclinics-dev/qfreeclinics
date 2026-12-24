import { hashToken } from "./hash.ts";
import { deleteOtp, dbEnabled, getOtp, putOtp, bumpOtp } from "./db.ts";
import { sendSms } from "./sms.ts";
import { msg91Widget, verifyAccessToken } from "./msg91.ts";

// OTP_MODE=fixed : everyone gets the same code (FIXED_OTP, default 123456). FOR TESTING ONLY.
// OTP_MODE=sms   : a random 6-digit code is sent through lib/sms.ts and checked here.
// OTP_MODE=msg91 : the MSG91 widget sends the code and checks it, see lib/msg91.ts.
// If OTP_MODE is not set, fixed mode works only outside production, so a live site can never
// start with a known code by accident.

export type OtpMode = "fixed" | "sms" | "msg91";

export function otpMode(): OtpMode | null {
  const m = process.env.OTP_MODE;
  if (m === "sms") return "sms";
  if (m === "msg91") return "msg91";
  if (m === "fixed") return "fixed";
  return process.env.NODE_ENV === "production" ? null : "fixed";
}

const fixedCode = () => process.env.FIXED_OTP ?? "123456";
const TTL_MS = 5 * 60000;
export const MAX_ATTEMPTS = 5;

const pepper = () => process.env.SESSION_SECRET ?? "dev";
const hashCode = (mobile: string, code: string) => hashToken(`${pepper()}:${mobile}:${code}`);

function randomCode(): string {
  const a = new Uint32Array(1);
  // Rejection sampling keeps all 6-digit codes equally likely.
  do crypto.getRandomValues(a);
  while (a[0] >= 4_294_000_000);
  return String(a[0] % 1_000_000).padStart(6, "0");
}

/** Returns "sent", or an error code. */
export async function sendOtp(mobile: string): Promise<"sent" | "NOT_CONFIGURED" | "SEND_FAILED"> {
  const mode = otpMode();
  if (!mode) return "NOT_CONFIGURED";
  if (mode === "fixed") return "sent";
  // The browser widget does the sending.
  if (mode === "msg91") return msg91Widget() ? "sent" : "NOT_CONFIGURED";
  if (!dbEnabled()) return "NOT_CONFIGURED";
  const code = randomCode();
  await putOtp(mobile, await hashCode(mobile, code), new Date(Date.now() + TTL_MS).toISOString());
  try {
    await sendSms({
      mobile,
      kind: "otp",
      text: `${code} is your QFree Clinics OTP. Valid for 5 minutes. Do not share it.`,
      vars: { code },
    });
  } catch (e) {
    console.error("sendSms failed", e);
    await deleteOtp(mobile);
    return "SEND_FAILED";
  }
  return "sent";
}

export async function verifyOtp(mobile: string, code: string): Promise<boolean> {
  const mode = otpMode();
  // In msg91 mode `code` is the widget's access token.
  if (mode === "msg91") return verifyAccessToken(mobile, code);
  if (!mode || !/^\d{6}$/.test(code)) return false;
  if (mode === "fixed") return code === fixedCode();
  const row = await getOtp(mobile);
  if (!row || new Date(row.expires_at).getTime() < Date.now() || row.attempts >= MAX_ATTEMPTS) return false;
  await bumpOtp(mobile, row.attempts + 1);
  if (row.code_hash !== (await hashCode(mobile, code))) return false;
  await deleteOtp(mobile);
  return true;
}
