import { STAFF_BOOK_DAYS } from "@/lib/leave";
import { clinicAccess, doctorEditAccess, doctorOf } from "@/lib/access";
import { daysOfDoctor, enforceLimits, hoursOfDoctor, openTokenCount, setDoctorLogin, setHours, staffOfClinic, updateDoctor } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { hhmm, validWindowInput } from "@/lib/slots";
import { addDays, todayIST } from "@/lib/time";
import { parseDoctor } from "@/lib/validate";

type Ctx = { params: Promise<{ id: string; did: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const { id, did } = await ctx.params;
  const a = await doctorEditAccess(req, id, did);
  if (!a.ok) return a.res;
  const d = await doctorOf(a.clinic.id, did);
  if (!d) return fail("NOT_FOUND", 404);
  const today = todayIST();
  const [hours, days] = await Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, today, addDays(today, STAFF_BOOK_DAYS))]);
  return json({ doctor: d, hours, days, today, self: a.self });
}

/** Changes the doctor's details and / or replaces the weekly timetable (`hours`). */
export async function POST(req: Request, ctx: Ctx) {
  const { id, did } = await ctx.params;
  const a = await doctorEditAccess(req, id, did);
  if (!a.ok) return a.res;
  const d = await doctorOf(a.clinic.id, did);
  if (!d) return fail("NOT_FOUND", 404);
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);

  // A doctor-login changes only their own profile text, minutes per patient, limits and timetable. Name, fee and login number stay with the owner.
  const locked = a.self ? { name: undefined, fee: undefined, mobile: undefined } : {};
  const p = parseDoctor({ ...body, queue_state: undefined, ...locked }, true);
  if ("error" in p) return fail(p.error, 400, { field: p.field });

  let rows: { weekday: number; start_time: string; end_time: string }[] | null = null;
  if (body.hours !== undefined) {
    if (!Array.isArray(body.hours) || body.hours.length > 7 * 4) return fail("INVALID_INPUT", 400, { field: "hours" });
    rows = [];
    for (const h of body.hours as Record<string, unknown>[]) {
      const w = validWindowInput(h?.start, h?.end);
      if (!h || !Number.isInteger(h.weekday) || (h.weekday as number) < 0 || (h.weekday as number) > 6 || !w) return fail("INVALID_INPUT", 400, { field: "hours" });
      rows.push({ weekday: h.weekday as number, start_time: w.start, end_time: w.end });
    }
    // Two windows of the same weekday must not overlap.
    for (let w = 0; w < 7; w++) {
      const list = rows.filter((r) => r.weekday === w).sort((x, y) => hhmm(x.start_time) - hhmm(y.start_time));
      for (let i = 1; i < list.length; i++) if (hhmm(list[i].start_time) < hhmm(list[i - 1].end_time)) return fail("INVALID_INPUT", 400, { field: "hours" });
    }
  }
  if (!Object.keys(p.value).length && rows === null) return fail("INVALID_INPUT", 400);
  if (p.value.mobile !== undefined) {
    const mobile = (p.value.mobile as string | null) ?? null;
    const taken = mobile && (await staffOfClinic(a.clinic.id)).some((x) => x.mobile === mobile && !(x.role === "doctor" && x.doctor_id === d.id));
    if (taken) return fail("MOBILE_TAKEN", 409, { field: "mobile" });
  }
  if (Object.keys(p.value).length) await updateDoctor(d.id, p.value);
  if (p.value.mobile !== undefined || p.value.name !== undefined) {
    const mobile = p.value.mobile !== undefined ? ((p.value.mobile as string | null) ?? null) : d.mobile;
    await setDoctorLogin(a.clinic.id, d.id, (p.value.name as string | undefined) ?? d.name, mobile);
  }
  if (rows) await setHours(d.id, rows);
  return json({ ok: true });
}

/** Removes a doctor. Refused while patients are still booked; their history stays. */
export async function DELETE(req: Request, ctx: Ctx) {
  const { id, did } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const d = await doctorOf(a.clinic.id, did);
  if (!d) return fail("NOT_FOUND", 404);
  if ((await openTokenCount(d.id, todayIST())) > 0) return fail("HAS_APPOINTMENTS", 409);
  await updateDoctor(d.id, { deleted_at: new Date().toISOString(), active: false });
  await setDoctorLogin(a.clinic.id, d.id, d.name, null);
  await enforceLimits(a.clinic.id); // a doctor that was inactive may now fit
  return json({ ok: true });
}
