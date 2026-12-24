import { isSuper } from "@/lib/access";
import { clientIp, fail, json, readJson } from "@/lib/http";
import { otpMode, sendOtp } from "@/lib/otp";
import { msg91Widget } from "@/lib/msg91";
import { allow } from "@/lib/rateLimit";
import { cleanMobile } from "@/lib/validate";

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const mobile = cleanMobile(body.mobile);
  if (!mobile) return fail("INVALID_MOBILE", 400);
  const ip = clientIp(req);
  // Each SMS costs money, so limit per number and per IP.
  if (!allow("otp-m:" + mobile, 1, 60_000) || !allow("otp-m-h:" + mobile, 5, 3_600_000) || !allow("otp-ip:" + ip, 20, 3_600_000)) {
    return fail("RATE_LIMITED", 429);
  }
  // The super admin login takes only the numbers in SUPER_ADMIN_MOBILES.
  if (body.admin === true && !isSuper(mobile)) return fail("NOT_ADMIN", 403);
  const r = await sendOtp(mobile);
  if (r !== "sent") return fail(r, r === "NOT_CONFIGURED" ? 503 : 502);
  const widget = otpMode() === "msg91" ? msg91Widget() : null;
  return json({ ok: true, testMode: otpMode() === "fixed", widget });
}
