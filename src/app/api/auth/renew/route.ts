import { isSuper } from "@/lib/access";
import { json } from "@/lib/http";
import { SESSION_COOKIE, SESSION_DAYS, cookieOptions, createSession, getSession } from "@/lib/session";

/**
 * Opening the app starts the login's days afresh, so somebody who keeps using it is not asked for an OTP again.
 * Not for the super admin: that login can do everything, so it still ends on its date.
 */
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s || isSuper(s.mobile)) return json({ ok: false });
  const res = json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSession(s.mobile, s.name, Date.now(), s.clinicId ?? null), cookieOptions(SESSION_DAYS * 86400));
  return res;
}
