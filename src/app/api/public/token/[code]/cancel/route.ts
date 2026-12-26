import { dbEnabled, getClinic, getDoctor, tokenByCode } from "@/lib/db";
import { clientIp, fail, json } from "@/lib/http";
import { applyAction, notify } from "@/lib/queueOps";
import { scheduleStaffAlert } from "@/lib/staffAlerts";
import { after } from "next/server";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { isCode } from "@/lib/validate";

/** Only a patient logged in with the token's mobile number may cancel it (also one booked without login). */
export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  if (!allow("pcx:" + clientIp(req), 30, 3_600_000)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  if (!isCode(code)) return fail("NOT_FOUND", 404);
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  const t = await tokenByCode(code);
  const c = t ? await getClinic(t.clinic_id) : null;
  const d = t && c ? await getDoctor(c.id, t.doctor_id) : null;
  if (!t || !c || !d) return fail("NOT_FOUND", 404);
  if (t.mobile !== s.mobile) return fail("FORBIDDEN", 403);
  const r = await applyAction(c, d, "cancel", t.id);
  if (!r.ok) return fail(r.error, r.error === "BAD_STATE" ? 409 : 400);
  after(() => notify(c, d, t, "self_cancelled").catch((e) => console.error("cancel message failed", e)));
  scheduleStaffAlert(c, d, t, s.mobile, "cancelled");
  return json({ ok: true });
}
