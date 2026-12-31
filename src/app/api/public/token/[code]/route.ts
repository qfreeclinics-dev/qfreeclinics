import { demoToken } from "@/lib/demoTokens";
import { dbEnabled, getClinic, getDoctor, tokenByCode, tokensOfDoctorDay } from "@/lib/db";
import { clientIp, fail, json } from "@/lib/http";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { refreshTimes } from "@/lib/settingsOps";
import { todayIST } from "@/lib/time";
import { isCode } from "@/lib/validate";
import { buildTokenView } from "@/lib/views";

export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  if (!allow("pt:" + clientIp(req), 120)) return fail("RATE_LIMITED", 429);
  const demo = demoToken(code, todayIST()); // never in production
  if (demo) return json(demo);
  if (!dbEnabled()) return fail("NO_DB", 503);
  if (!isCode(code)) return fail("NOT_FOUND", 404);
  const t = await tokenByCode(code);
  const c = t ? await getClinic(t.clinic_id) : null;
  const d = t && c ? await getDoctor(c.id, t.doctor_id) : null;
  if (!t || !c || !d) return fail("NOT_FOUND", 404);
  const day = todayIST();
  const todays = t.day === day ? await tokensOfDoctorDay(d.id, day) : [];
  const session = await getSession(req);
  return json({ ...buildTokenView(c, d, todays, t, day, session?.mobile ?? null), refreshSec: (await refreshTimes()).token });
}
