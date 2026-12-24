import { clinicAccess, pickDoctor } from "@/lib/access";
import { fail, json, readJson } from "@/lib/http";
import { cleanReason } from "@/lib/leave";
import { finishDay } from "@/lib/leaveOps";

/** Body: { doctorId, reason }. The doctor stops for today: see finishDay. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const d = await pickDoctor(a, body.doctorId);
  if (!d) return fail("NOT_FOUND", 404);
  const reason = cleanReason(body.reason);
  if (!reason || reason.length < 3) return fail("INVALID_INPUT", 400, { field: "reason" });
  return json({ ok: true, cancelled: await finishDay(a.clinic, d, reason) });
}
