import { clinicAccess } from "@/lib/access";
import { doctorsOfClinic } from "@/lib/db";
import { changeExtras, clinicExtras } from "@/lib/extrasOps";
import { fail, json, readJson } from "@/lib/http";
import { setOnline } from "@/lib/pause";

/** The owner's online booking switches, for the whole clinic and for each doctor. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await clinicAccess(req, (await ctx.params).id, true);
  if (!a.ok) return a.res;
  const off = (await clinicExtras(a.clinic.id)).onlineOff;
  const doctors = (await doctorsOfClinic(a.clinic.id)).filter((d) => d.active);
  return json({ clinic: !off?.clinic, doctors: doctors.map((d) => ({ id: d.id, name: d.name, on: !off?.doctors?.includes(d.id) })) });
}

/** `{ doctorId: number | null, on }`: null = the whole clinic. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await clinicAccess(req, (await ctx.params).id, true);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  const { doctorId, on } = body ?? {};
  if (typeof on !== "boolean" || (doctorId !== null && typeof doctorId !== "number")) return fail("INVALID_INPUT", 400);
  if (doctorId !== null && !(await doctorsOfClinic(a.clinic.id)).some((d) => d.id === doctorId)) return fail("NOT_FOUND", 404);
  await changeExtras(a.clinic.id, (x) => ({ ...x, onlineOff: setOnline(x.onlineOff, doctorId as number | null, on) }));
  return json({ ok: true });
}
