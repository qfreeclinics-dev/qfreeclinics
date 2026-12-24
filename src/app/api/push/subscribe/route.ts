import { dbEnabled, saveSub } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";

export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  if (!allow("ps:" + s.mobile, 20, 3_600_000)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  const body = await readJson(req);
  const keys = body?.keys as { p256dh?: unknown; auth?: unknown } | undefined;
  const endpoint = body?.endpoint;
  if (typeof endpoint !== "string" || !/^https:\/\/[^\s]{10,1000}$/.test(endpoint) || typeof keys?.p256dh !== "string" || typeof keys?.auth !== "string" || keys.p256dh.length > 200 || keys.auth.length > 100) {
    return fail("INVALID_INPUT", 400);
  }
  await saveSub(s.mobile, { endpoint, p256dh: keys.p256dh, auth: keys.auth });
  return json({ ok: true });
}
