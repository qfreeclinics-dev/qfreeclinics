import { NextResponse } from "next/server";
import { isSuper, onlyDeletedClinics } from "@/lib/access";
import { dbEnabled, upsertUser } from "@/lib/db";
import { clientIp, fail, readJson } from "@/lib/http";
import { otpMode, verifyOtp } from "@/lib/otp";
import { allow } from "@/lib/rateLimit";
import { SESSION_COOKIE, SESSION_DAYS, cookieOptions, createSession } from "@/lib/session";
import { cleanMobile } from "@/lib/validate";

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const mobile = cleanMobile(body.mobile);
  const given = otpMode() === "msg91" ? body.accessToken : body.code;
  const code = typeof given === "string" ? given : "";
  if (!mobile) return fail("INVALID_MOBILE", 400);
  const ip = clientIp(req);
  if (!allow("otp-v:" + mobile, 10, 600_000) || !allow("otp-v-ip:" + ip, 30, 600_000)) return fail("RATE_LIMITED", 429);
  // The super admin login takes only the numbers in SUPER_ADMIN_MOBILES.
  if (body.admin === true && !isSuper(mobile)) return fail("NOT_ADMIN", 403);
  if (!(await verifyOtp(mobile, code))) return fail("WRONG_OTP", 401);

  // checked after the OTP, so nobody can use this to find out about another number
  if (dbEnabled() && (await onlyDeletedClinics(mobile))) return fail("CLINIC_DELETED", 403);

  const user = await upsertUser(mobile);
  const res = NextResponse.json({ ok: true, mobile, name: user?.name ?? null });
  res.cookies.set(SESSION_COOKIE, await createSession(mobile, user?.name ?? null), cookieOptions(SESSION_DAYS * 86400));
  return res;
}
