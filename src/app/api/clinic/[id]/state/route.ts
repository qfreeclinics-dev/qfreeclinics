import { clinicAccess, pickDoctor } from "@/lib/access";
import { updateDoctor } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";

/** Open / Break / Closed for one doctor today. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  const state = body?.state;
  if (state !== "open" && state !== "break" && state !== "closed") return fail("INVALID_INPUT", 400);
  const d = await pickDoctor(a, body?.doctorId);
  if (!d) return fail("NOT_FOUND", 404);
  if (a.clinic.status !== "active" || !d.active) return fail("NOT_ACTIVE", 403);
  await updateDoctor(d.id, { queue_state: state });
  return json({ ok: true });
}
