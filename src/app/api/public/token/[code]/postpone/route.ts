import { dbEnabled, getClinic, getDoctor, tokenByCode, tokensOfDoctorDay } from "@/lib/db";
import { clientIp, fail, json, readJson } from "@/lib/http";
import { MIN_LATER, waitingOrder } from "@/lib/queue";
import { postponeToken } from "@/lib/queueOps";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { isCode } from "@/lib/validate";

const STATUS: Record<string, number> = { NOT_FOUND: 404, BAD_STATE: 409, LIMIT_REACHED: 409, NOBODY_BEHIND: 409, FEW_BEHIND: 409 };

/** "I have urgent work: let {skip} more patients go before me." Only the logged-in patient, only for today's waiting token. */
export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  if (!allow("ppp:" + clientIp(req), 30, 3_600_000)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  if (!isCode(code)) return fail("NOT_FOUND", 404);
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  const body = await readJson(req);
  const skip = body?.skip;
  if (typeof skip !== "number" || !Number.isInteger(skip) || skip < MIN_LATER || skip > 500) return fail("INVALID_INPUT", 400);
  const t = await tokenByCode(code);
  const c = t ? await getClinic(t.clinic_id) : null;
  const d = t && c ? await getDoctor(c.id, t.doctor_id) : null;
  if (!t || !c || !d) return fail("NOT_FOUND", 404);
  if (t.mobile !== s.mobile) return fail("FORBIDDEN", 403);
  const line = waitingOrder(await tokensOfDoctorDay(d.id, t.day));
  const at = line.findIndex((x) => x.id === t.id);
  if (at >= 0 && line.length - at - 1 < MIN_LATER) return fail("FEW_BEHIND", STATUS.FEW_BEHIND);
  const r = await postponeToken(c, d, t.id, skip);
  if (!r.ok) return fail(r.error, STATUS[r.error] ?? 400);
  return json({ ok: true, ahead: r.ahead });
}
