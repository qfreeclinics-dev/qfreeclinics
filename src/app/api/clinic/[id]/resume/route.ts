import { clinicAccess, pickDoctor } from "@/lib/access";
import { fail, json, readJson } from "@/lib/http";
import { resumeToday } from "@/lib/leaveOps";

/** Body: { doctorId }. The doctor is working today after all: see resumeToday. Open to whoever may "Finish for today". */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const d = await pickDoctor(a, body.doctorId);
  if (!d) return fail("NOT_FOUND", 404);
  if (!(await resumeToday(a.clinic, d, a.mobile))) return fail("INVALID_INPUT", 400);
  return json({ ok: true });
}
