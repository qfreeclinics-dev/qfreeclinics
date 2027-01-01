import { bookedSlots, closedDaysOf, daysOfDoctor, dbEnabled, doctorById, getClinic, hoursOfDoctor } from "@/lib/db";
import { extraWindows } from "@/lib/extra";
import { doctorExtra, doctorOnlineStopped, doctorPaused } from "@/lib/extrasOps";
import { clientIp, fail, json } from "@/lib/http";
import { bookingWindow } from "@/lib/leave";
import { isLive } from "@/lib/plan";
import { queueOffer } from "@/lib/queueOps";
import { allow } from "@/lib/rateLimit";
import { dayKind, slotsFor, windowsFor } from "@/lib/slots";
import { addDays, todayIST } from "@/lib/time";

/** Free and taken slots of one doctor on one day. Shows no patient information. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const day = new URL(req.url).searchParams.get("day") ?? "";
  if (!allow("sl:" + clientIp(req), 120)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  if (!Number.isInteger(id) || id <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("INVALID_INPUT", 400);
  const d = await doctorById(id);
  const c = d ? await getClinic(d.clinic_id) : null;
  if (!d || !c || c.status === "pending") return fail("NOT_FOUND", 404);
  const today = todayIST();
  if (day < today || day > addDays(today, bookingWindow(c.advance_days))) return json({ day, kind: "off", slots: [] });
  const closed = (await closedDaysOf(c.id, day, day))[0];
  if (closed) return json({ day, kind: "off", closed: true, reason: closed.reason, slots: [] });
  const [hours, days, booked] = await Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, day, day), bookedSlots(d.id, day, day)]);
  if (await doctorOnlineStopped(c.id, d.id)) return json({ day, kind: "off", paused: true, stopped: true, slots: [], queue: null });
  if (day === today && (await doctorPaused(c.id, d.id, day)).online) return json({ day, kind: "off", paused: true, slots: [], queue: null });
  const open = isLive(c, day) && d.active;
  const slots = open ? slotsFor(day, d.consult_minutes, [...windowsFor(day, hours, days), ...extraWindows(await doctorExtra(c.id, d.id), day)], booked.map((b) => b.slot_at), Date.now(), 5) : [];
  const queue = day === today ? await queueOffer(c, d) : null;
  // only counts and times: no patient information
  return json({ day, kind: dayKind(day, hours, days), slots, queue });
}
