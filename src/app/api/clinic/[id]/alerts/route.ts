import { clinicAccess } from "@/lib/access";
import { setStaffNotify, staffOfClinic } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";

/** A doctor's or nurse's own switch for the "new booking" push. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await clinicAccess(req, (await ctx.params).id);
  if (!a.ok) return a.res;
  const mine = a.role === "doctor" || a.role === "nurse" ? (await staffOfClinic(a.clinic.id)).find((s) => s.mobile === a.mobile) : undefined;
  return json({ applicable: Boolean(mine), on: mine?.notify !== false });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await clinicAccess(req, (await ctx.params).id);
  if (!a.ok) return a.res;
  if (a.role !== "doctor" && a.role !== "nurse") return fail("FORBIDDEN", 403);
  const body = await readJson(req);
  if (typeof body?.on !== "boolean") return fail("INVALID_INPUT", 400);
  if (!(await setStaffNotify(a.clinic.id, a.mobile, body.on))) return fail("NOT_CONFIGURED", 503);
  return json({ ok: true, on: body.on });
}
