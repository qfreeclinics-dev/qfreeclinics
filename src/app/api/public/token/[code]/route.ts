import { demoToken } from "@/lib/demoTokens";
import { dbEnabled, getClinic, getDoctor, tokenByCode, tokensOfDoctorDay } from "@/lib/db";
import { nextVisitOn } from "@/lib/extrasOps";
import { clientIp, fail, json } from "@/lib/http";
import { visitNotedFor } from "@/lib/nextVisitDb";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { refreshTimes } from "@/lib/settingsOps";
import { todayIST } from "@/lib/time";
import { isCode } from "@/lib/validate";
import { buildTokenView } from "@/lib/views";
import type { TokenRow } from "@/lib/types";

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
  const view = buildTokenView(c, d, todays, t, day, session?.mobile ?? null);
  return json({ ...view, nextVisit: await nextVisitOfToken(t, day, view.canManage), refreshSec: (await refreshTimes()).token });
}

/** What the desk noted at this visit. The reason is medical and a token link gets shared, so only the patient's own login sees it. */
async function nextVisitOfToken(t: TokenRow, today: string, own: boolean) {
  if (t.status !== "serving" && t.status !== "done") return null;
  try {
    if (!(await nextVisitOn(t.clinic_id))) return null;
    const v = await visitNotedFor(t, today);
    if (!v) return null;
    return { dueOn: v.due_on, doctor: (await getDoctor(t.clinic_id, v.doctor_id))?.name ?? "", reason: own ? v.reason : null };
  } catch (e) {
    console.error("next visit for token page failed", e);
    return null; // the token itself must still show
  }
}
