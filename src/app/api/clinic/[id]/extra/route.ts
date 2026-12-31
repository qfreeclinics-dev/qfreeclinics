import { clinicAccess, pickDoctor } from "@/lib/access";
import { bookedSlots, closedDaysOf, daysOfDoctor, hoursOfDoctor } from "@/lib/db";
import { extraWindows, planExtra } from "@/lib/extra";
import { changeExtras, doctorExtra } from "@/lib/extrasOps";
import { fail, json, readJson } from "@/lib/http";
import { dayKind, hhmm, istParts, windowsFor } from "@/lib/slots";
import { todayIST } from "@/lib/time";

/** `{ doctorId, count, minutes }`: adds more tokens to today from now on, `minutes` apart. Patients can book them at once. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  const d = body ? await pickDoctor(a, body.doctorId) : null;
  if (!body || !d) return fail("NOT_FOUND", 404);
  const count = Number(body.count);
  const step = Number(body.minutes);
  if (!Number.isInteger(count) || count < 1 || count > 30 || !Number.isInteger(step) || step < 3 || step > 60) return fail("INVALID_INPUT", 400);
  const day = todayIST();
  if (!d.active) return fail("DOCTOR_INACTIVE", 403);
  if ((await closedDaysOf(a.clinic.id, day, day)).length) return fail("CLINIC_CLOSED", 409);
  const [hours, days, have, booked] = await Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, day, day), doctorExtra(a.clinic.id, d.id), bookedSlots(d.id, day, day)]);
  if (dayKind(day, hours, days) === "leave") return fail("SLOT_UNAVAILABLE", 409);
  const windows = [...windowsFor(day, hours, days), ...extraWindows(have, day)];
  const minutesOf = (iso: string) => hhmm(istParts(iso).time);
  const blocks = planExtra(day, windows, booked.map((b) => minutesOf(b.slot_at)), minutesOf(new Date().toISOString()), count, step);
  if (!blocks) return fail("SLOT_UNAVAILABLE", 409);
  // older days are dropped while we are here
  await changeExtras(a.clinic.id, (x) => ({ ...x, slots: { ...x.slots, [d.id]: [...(x.slots?.[d.id] ?? []).filter((s) => s.day >= day), ...blocks] } }));
  return json({ ok: true, from: blocks[0].from });
}
