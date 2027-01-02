import { clinicAccess, pickDoctor } from "@/lib/access";
import { doctorsOfClinic } from "@/lib/db";
import { nextVisitOn } from "@/lib/extrasOps";
import { fail, json, readJson } from "@/lib/http";
import { bucketOf, validDue } from "@/lib/nextVisit";
import { addVisit, bookedVisits, cancelVisit, noTable, visitToken, visitsOfClinic } from "@/lib/nextVisitDb";
import { addDays, todayIST } from "@/lib/time";

/** The clinic's list of who should come again. A doctor sees their own, a nurse the doctors she handles. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await clinicAccess(req, (await ctx.params).id);
  if (!a.ok) return a.res;
  if (!(await nextVisitOn(a.clinic.id))) return fail("FEATURE_OFF", 403);
  const today = todayIST();
  const list = await visitsOfClinic(a.clinic.id, addDays(today, -30));
  if (!list) return json({ ready: false, visits: [] });
  const mine = list.filter((v) => (a.doctorId === null || v.doctor_id === a.doctorId) && (!a.allowed || a.allowed.includes(v.doctor_id)));
  const [booked, doctors] = await Promise.all([bookedVisits(a.clinic.id, mine), doctorsOfClinic(a.clinic.id)]);
  const visits = mine.flatMap((v) => {
    const tab = bucketOf(v.due_on, booked.has(v.id), today);
    return tab ? [{ id: v.id, name: v.name, mobile: v.mobile, dueOn: v.due_on, reason: v.reason, doctor: doctors.find((d) => d.id === v.doctor_id)?.name ?? "", booked: booked.has(v.id), tab }] : [];
  });
  return json({ ready: true, clinic: a.clinic.name, slug: a.clinic.slug, visits });
}

/** `{ tokenId, doctorId, dueOn, reason }`: the patient of this token should come again. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await clinicAccess(req, (await ctx.params).id);
  if (!a.ok) return a.res;
  if (!(await nextVisitOn(a.clinic.id))) return fail("FEATURE_OFF", 403);
  const body = await readJson(req);
  const due = validDue(body?.dueOn, todayIST());
  if (!body || !due || !Number.isInteger(body.tokenId)) return fail("INVALID_INPUT", 400);
  const d = await pickDoctor(a, body.doctorId);
  const t = await visitToken(a.clinic.id, body.tokenId as number);
  if (!d || !t) return fail("NOT_FOUND", 404);
  // without a number the patient can neither see it nor be reminded
  if (!t.mobile) return fail("INVALID_INPUT", 400);
  try {
    await addVisit({ clinic_id: a.clinic.id, doctor_id: d.id, mobile: t.mobile, name: t.name, due_on: due, reason: String(body.reason ?? "").trim().slice(0, 40) || null, created_by: "staff" });
  } catch (e) {
    if (noTable(e)) return fail("NOT_READY", 503);
    throw e;
  }
  return json({ ok: true });
}

/** `{ id }`: takes one off the list. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await clinicAccess(req, (await ctx.params).id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body || !Number.isInteger(body.id)) return fail("INVALID_INPUT", 400);
  const doctors = a.doctorId !== null ? [a.doctorId] : a.allowed;
  if (!(await cancelVisit(body.id as number, `clinic_id=eq.${a.clinic.id}${doctors ? `&doctor_id=in.(${doctors.join(",")})` : ""}`))) return fail("NOT_FOUND", 404);
  return json({ ok: true });
}
