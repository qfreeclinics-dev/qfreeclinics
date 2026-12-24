import { clinicAccess } from "@/lib/access";
import { getLeave } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { approveLeave, cancelLeave, rejectLeave } from "@/lib/leaveOps";

/**
 * approve / reject: the owner (or super admin) decides a pending request.
 * cancel: the person who asked takes their own request back (pending or approved).
 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; lid: string }> }) {
  const { id, lid } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const lidN = Number(lid);
  if (!Number.isInteger(lidN) || lidN <= 0) return fail("NOT_FOUND", 404);
  const r = await getLeave(a.clinic.id, lidN);
  if (!r) return fail("NOT_FOUND", 404);
  const body = await readJson(req);
  const action = body?.action;
  const note = typeof body?.note === "string" && body.note.trim() ? body.note.trim().replace(/[<>]/g, "").slice(0, 120) : null;
  const boss = a.role === "owner" || a.role === "super";

  if (action === "cancel") {
    if (r.mobile !== a.mobile) return fail("FORBIDDEN", 403);
    return (await cancelLeave(a.clinic, r, a.mobile)) ? json({ ok: true }) : fail("BAD_STATE", 409);
  }
  if (!boss) return fail("FORBIDDEN", 403);
  if (action === "approve") {
    const x = await approveLeave(a.clinic, r, a.mobile, note);
    return x.ok ? json({ ok: true, cancelled: x.cancelled }) : fail(x.error, 409);
  }
  if (action === "reject") return (await rejectLeave(a.clinic, r, a.mobile, note)) ? json({ ok: true }) : fail("BAD_STATE", 409);
  return fail("INVALID_INPUT", 400);
}
