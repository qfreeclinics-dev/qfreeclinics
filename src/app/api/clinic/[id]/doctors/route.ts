import { clinicAccess } from "@/lib/access";
import { doctorsOfClinic, enforceLimits, insertDoctor, removedDoctorsOfClinic, setDoctorLogin, setHours, staffOfClinic, updateDoctor } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { parseDoctor } from "@/lib/validate";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const doctors = await doctorsOfClinic(a.clinic.id);
  const removed = (await removedDoctorsOfClinic(a.clinic.id)).map((d) => ({ id: d.id, name: d.name, speciality: d.speciality }));
  return json({ doctors, removed, maxDoctors: a.clinic.max_doctors, usedDoctors: doctors.length });
}

/** Brings a removed doctor back, with their timetable and history. The login comes back if nobody else took the number. */
async function restore(clinicId: number, max: number, doctorId: number): Promise<Response> {
  const d = (await removedDoctorsOfClinic(clinicId)).find((x) => x.id === doctorId);
  if (!d) return fail("NOT_FOUND", 404);
  if ((await doctorsOfClinic(clinicId)).length >= max) return fail("LIMIT_REACHED", 409);
  await updateDoctor(d.id, { deleted_at: null, active: true });
  if (d.mobile && !(await staffOfClinic(clinicId)).some((x) => x.mobile === d.mobile)) await setDoctorLogin(clinicId, d.id, d.name, d.mobile);
  await enforceLimits(clinicId);
  return json({ ok: true });
}

/** Adds a doctor with a default Monday-Saturday timetable (9-1 and 5-8) that the owner then edits. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  if (body.restore !== undefined) return restore(a.clinic.id, a.clinic.max_doctors, Number(body.restore));
  const p = parseDoctor(body, false);
  if ("error" in p) return fail(p.error, 400, { field: p.field });
  if (!(p.value as { gender?: string }).gender) return fail("INVALID_INPUT", 400, { field: "gender" });
  const existing = await doctorsOfClinic(a.clinic.id);
  if (existing.length >= a.clinic.max_doctors) return fail("LIMIT_REACHED", 409);
  const mobile = (p.value.mobile as string | null | undefined) ?? null;
  if (mobile && (await staffOfClinic(a.clinic.id)).some((x) => x.mobile === mobile)) return fail("MOBILE_TAKEN", 409, { field: "mobile" });
  const d = await insertDoctor({ ...p.value, clinic_id: a.clinic.id, active: true });
  if (mobile) await setDoctorLogin(a.clinic.id, d.id, d.name, mobile);
  const rows = [1, 2, 3, 4, 5, 6].flatMap((w) => [
    { weekday: w, start_time: "09:00", end_time: "13:00" },
    { weekday: w, start_time: "17:00", end_time: "20:00" },
  ]);
  await setHours(d.id, rows);
  return json({ ok: true, id: d.id });
}
