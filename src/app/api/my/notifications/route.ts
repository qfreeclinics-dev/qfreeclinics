import { dbEnabled, markNotificationsRead, notificationsOf } from "@/lib/db";
import { fail, json } from "@/lib/http";
import { getSession } from "@/lib/session";

export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  if (!dbEnabled()) return fail("NO_DB", 503);
  // only the last two days are shown
  const since = Date.now() - 48 * 3600000;
  const list = (await notificationsOf(s.mobile, s.clinicId)).filter((n) => new Date(n.created_at).getTime() >= since && !n.url?.startsWith("/clinic/"));
  return json({ unread: list.filter((n) => !n.read_at).length, notifications: list });
}

/** Marks everything as read. */
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  if (!dbEnabled()) return fail("NO_DB", 503);
  await markNotificationsRead(s.mobile, (await notificationsOf(s.mobile, s.clinicId)).filter((n) => !n.url?.startsWith("/clinic/")).map((n) => n.id));
  return json({ ok: true });
}
