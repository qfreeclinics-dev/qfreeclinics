import { addDemoRequest, dbEnabled } from "@/lib/db";
import { clientIp, fail, json, readJson } from "@/lib/http";
import { allow } from "@/lib/rateLimit";
import { cleanMobile } from "@/lib/validate";

/** A clinic asks for a demo from the home page: only its mobile number, for the super admin to call back. */
export async function POST(req: Request) {
  if (!allow("demo-ip:" + clientIp(req), 5, 3_600_000)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const mobile = cleanMobile(body.mobile);
  if (!mobile) return fail("INVALID_MOBILE", 400);
  await addDemoRequest(mobile);
  return json({ ok: true });
}
