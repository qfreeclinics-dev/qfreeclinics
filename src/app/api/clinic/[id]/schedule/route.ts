import { clinicAccess, pickDoctor } from "@/lib/access";
import { closedDaysOf, daysOfDoctor, hoursOfDoctor, tokensOfDoctorDay } from "@/lib/db";
import { extraWindows } from "@/lib/extra";
import { doctorExtra } from "@/lib/extrasOps";
import { fail, json } from "@/lib/http";
import { STAFF_BOOK_DAYS } from "@/lib/leave";
import { dayKind, istParts, slotsFor, windowsFor } from "@/lib/slots";
import { addDays, todayIST } from "@/lib/time";

/** One doctor's day for the front desk: every slot, and who holds it. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const u = new URL(req.url).searchParams;
  const d = await pickDoctor(a, u.get("doctor"));
  const day = u.get("day") ?? todayIST();
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("INVALID_INPUT", 400);
  if (day > addDays(todayIST(), STAFF_BOOK_DAYS)) return json({ day, kind: "off", tooFar: true, slots: [], orphans: [] });
  const closed = (await closedDaysOf(a.clinic.id, day, day))[0];
  if (closed) return json({ day, kind: "off", closed: true, reason: closed.reason, slots: [], orphans: [] });
  const [hours, days, tokens] = await Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, day, day), tokensOfDoctorDay(d.id, day)]);
  const live = tokens.filter((t) => t.status !== "cancelled");
  const booked = live.filter((t) => t.slot_at);
  const slots = slotsFor(day, d.consult_minutes, [...windowsFor(day, hours, days), ...extraWindows(await doctorExtra(a.clinic.id, d.id), day)], booked.map((t) => t.slot_at as string), Date.now(), -(d.consult_minutes - 1));
  const holder = (at: string) => booked.find((t) => new Date(t.slot_at as string).getTime() === new Date(at).getTime());
  return json({
    day,
    kind: dayKind(day, hours, days),
    slots: slots.map((s) => {
      const t = holder(s.at);
      return { ...s, booking: t ? { id: t.id, number: t.number, name: t.name, mobile: t.mobile, status: t.status, source: t.source } : null };
    }),
    // Slot times outside today's timetable that still hold a booking (e.g. after a timetable change)
    orphans: booked.filter((t) => !slots.some((s) => new Date(s.at).getTime() === new Date(t.slot_at as string).getTime())).map((t) => ({ id: t.id, number: t.number, name: t.name, mobile: t.mobile, status: t.status, time: istParts(t.slot_at as string).time })),
  });
}
