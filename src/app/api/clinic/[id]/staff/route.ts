import { clinicAccess } from "@/lib/access";
import { setStaffGender, addStaff, doctorsOfClinic, enforceLimits, removeStaff, setNurseDoctors, setStaffName, staffOfClinic, upsertUser } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { uncoveredDoctors } from "@/lib/queue";
import { cleanMobile, cleanName } from "@/lib/validate";
import { GENDERS } from "@/lib/types";

const gender = (v: unknown) => GENDERS.find((g) => g === v) ?? null;

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const staff = await staffOfClinic(a.clinic.id);
  const nurses = staff.filter((s) => s.role === "nurse" && s.active);
  const doctors = (await doctorsOfClinic(a.clinic.id)).filter((d) => d.active);
  // doctors that no active nurse handles (a nurse with "all doctors" handles everybody)
  const uncovered = uncoveredDoctors(doctors, nurses).map((d) => ({ id: d.id, name: d.name }));
  return json({ staff, doctors: doctors.map((d) => ({ id: d.id, name: d.name })), uncovered, maxNurses: a.clinic.max_nurses, usedNurses: staff.filter((s) => s.role === "nurse").length });
}

/** `doctorIds`: null / missing = all doctors, otherwise 1 to 50 doctor ids that belong to this clinic. */
async function parseDoctorIds(clinicId: number, raw: unknown): Promise<{ ok: true; ids: number[] | null } | { ok: false }> {
  if (raw === undefined || raw === null) return { ok: true, ids: null };
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 50) return { ok: false };
  const ids = [...new Set(raw.map(Number))];
  const valid = new Set((await doctorsOfClinic(clinicId)).map((d) => d.id));
  if (!ids.every((n) => Number.isInteger(n) && valid.has(n))) return { ok: false };
  return { ok: true, ids };
}

/** Adds a nurse. Over the plan limit it is refused (a nurse already marked inactive still counts). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  const mobile = cleanMobile(body?.mobile);
  if (!mobile) return fail("INVALID_MOBILE", 400);
  const name = body?.name ? cleanName(body.name) : null;
  if (body?.name && !name) return fail("INVALID_NAME", 400);
  const g = gender(body?.gender);
  if (!g) return fail("INVALID_INPUT", 400, { field: "gender" });
  const staff = await staffOfClinic(a.clinic.id);
  if (staff.some((s) => s.mobile === mobile)) return fail("ALREADY", 409);
  if (staff.filter((s) => s.role === "nurse").length >= a.clinic.max_nurses) return fail("LIMIT_REACHED", 409);
  const di = await parseDoctorIds(a.clinic.id, body?.doctorIds);
  if (!di.ok) return fail("INVALID_INPUT", 400);
  await addStaff(a.clinic.id, mobile, name, "nurse", null, di.ids);
  await setStaffGender(a.clinic.id, mobile, g);
  await upsertUser(mobile);
  return json({ ok: true });
}

/** Changes a nurse's name and gender, or which doctors they handle. Only the fields that are sent change. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  const mobile = cleanMobile(body?.mobile);
  if (!mobile) return fail("INVALID_MOBILE", 400);
  const nurse = (await staffOfClinic(a.clinic.id)).find((s) => s.mobile === mobile && s.role === "nurse");
  if (!nurse) return fail("NOT_FOUND", 404);
  if (body && "doctorIds" in body) {
    const di = await parseDoctorIds(a.clinic.id, body.doctorIds);
    if (!di.ok) return fail("INVALID_INPUT", 400);
    await setNurseDoctors(a.clinic.id, mobile, di.ids);
  }
  if (body && "name" in body) {
    const name = body.name ? cleanName(body.name) : null;
    if (body.name && !name) return fail("INVALID_NAME", 400);
    await setStaffName(a.clinic.id, mobile, name);
  }
  const g = gender(body?.gender);
  if (g) await setStaffGender(a.clinic.id, mobile, g);
  return json({ ok: true });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  const mobile = cleanMobile(body?.mobile);
  if (!mobile) return fail("INVALID_MOBILE", 400);
  await removeStaff(a.clinic.id, mobile);
  await enforceLimits(a.clinic.id); // a nurse that was inactive may now fit
  return json({ ok: true });
}
