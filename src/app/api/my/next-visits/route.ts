import { dbEnabled, doctorsOfClinic, getClinicBySlug } from "@/lib/db";
import { nextVisitOn } from "@/lib/extrasOps";
import { fail, json, readJson } from "@/lib/http";
import { validDue } from "@/lib/nextVisit";
import { addVisit, bookedVisits, cancelVisit, moveVisit, noTable, visitsOfMobile } from "@/lib/nextVisitDb";
import { getSession } from "@/lib/session";
import { todayIST } from "@/lib/time";

/** The logged-in patient's own next visits at one clinic (?clinic=slug), from today on. Booked ones are marked; cancelled ones are gone. */
export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  if (!dbEnabled()) return fail("NO_DB", 503);
  const c = await getClinicBySlug(new URL(req.url).searchParams.get("clinic") ?? "");
  if (!c) return fail("NOT_FOUND", 404);
  if (!(await nextVisitOn(c.id))) return json({ ready: false, visits: [] });
  const list = await visitsOfMobile(s.mobile, todayIST(), c.id);
  if (!list) return json({ ready: false, visits: [] });
  const booked = await bookedVisits(c.id, list);
  return json({ ready: true, visits: list.map((v) => ({ id: v.id, doctorId: v.doctor_id, name: v.name, dueOn: v.due_on, reason: v.reason, booked: booked.has(v.id) })) });
}

/** `{ clinic, doctorId, name, dueOn, reason }`: the patient's own reminder. */
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  const body = await readJson(req);
  const c = body ? await getClinicBySlug(String(body.clinic ?? "")) : null;
  if (!body || !c || c.status !== "active") return fail("NOT_FOUND", 404);
  if (!(await nextVisitOn(c.id))) return fail("FEATURE_OFF", 403);
  const today = todayIST();
  const due = validDue(body.dueOn, today);
  const name = String(body.name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  const doctor = (await doctorsOfClinic(c.id)).find((d) => d.id === body.doctorId && d.active);
  if (!due || name.length < 2 || !doctor) return fail("INVALID_INPUT", 400);
  const open = await visitsOfMobile(s.mobile, today, c.id);
  if (!open) return fail("NOT_READY", 503);
  if (open.length >= 10) return fail("LIMIT_REACHED", 409);
  await addVisit({ clinic_id: c.id, doctor_id: doctor.id, mobile: s.mobile, name, due_on: due, reason: String(body.reason ?? "").trim().slice(0, 40) || null, created_by: "patient" });
  return json({ ok: true });
}

/** `{ id, dueOn }`: another date. */
export async function PATCH(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  const body = await readJson(req);
  const due = validDue(body?.dueOn, todayIST());
  if (!body || !due || !Number.isInteger(body.id)) return fail("INVALID_INPUT", 400);
  try {
    if (!(await moveVisit(body.id as number, s.mobile, due))) return fail("NOT_FOUND", 404);
  } catch (e) {
    if (noTable(e)) return fail("NOT_READY", 503);
    throw e;
  }
  return json({ ok: true });
}

/** `{ id }`: the patient does not want the reminder. */
export async function DELETE(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  const body = await readJson(req);
  if (!body || !Number.isInteger(body.id)) return fail("INVALID_INPUT", 400);
  if (!(await cancelVisit(body.id as number, `mobile=eq.${encodeURIComponent(s.mobile)}`))) return fail("NOT_FOUND", 404);
  return json({ ok: true });
}
