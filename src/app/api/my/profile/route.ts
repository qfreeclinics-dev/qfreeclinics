import { NextResponse } from "next/server";
import { dbEnabled, saveUserName } from "@/lib/db";
import { fail, readJson } from "@/lib/http";
import { allow } from "@/lib/rateLimit";
import { SESSION_COOKIE, SESSION_DAYS, cookieOptions, createSession, getSession } from "@/lib/session";
import { cleanName } from "@/lib/validate";

/** The logged-in person saves their own name. */
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  if (!allow("profile:" + s.mobile, 20, 3_600_000)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  const name = cleanName((await readJson(req))?.name);
  if (!name) return fail("INVALID_NAME", 400);
  await saveUserName(s.mobile, name);
  // the login carries the name, so it is written again with the new one
  const res = NextResponse.json({ ok: true, name });
  res.cookies.set(SESSION_COOKIE, await createSession(s.mobile, name, Date.now(), s.clinicId), cookieOptions(SESSION_DAYS * 86400));
  return res;
}
