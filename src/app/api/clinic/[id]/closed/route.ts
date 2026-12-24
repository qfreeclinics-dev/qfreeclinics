import { clinicAccess } from "@/lib/access";
import { addClosedDays, closedDaysOf, removeClosedDay } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { cleanLeaveDays, cleanReason } from "@/lib/leave";
import { closeDays } from "@/lib/leaveOps";
import { addDays, todayIST } from "@/lib/time";

/** Days the whole clinic is closed (holiday, function), from today for 180 days. Every staff member may look. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const today = todayIST();
  return json({ today, days: await closedDaysOf(a.clinic.id, today, addDays(today, 180)) });
}

/**
 * The owner closes the clinic on one or more dates. Patients already booked on those dates are cancelled and told.
 * Body: { days: ["2027-01-14", ...], reason? }.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const days = cleanLeaveDays(body.days, todayIST());
  if (!days) return fail("INVALID_INPUT", 400, { field: "days" });
  const reason = cleanReason(body.reason);
  await addClosedDays(a.clinic.id, days, reason);
  const cancelled = await closeDays(a.clinic, days);
  return json({ ok: true, cancelled });
}

/** Opens a closed day again (cancelled patients stay cancelled). */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  const day = body?.day;
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("INVALID_INPUT", 400);
  await removeClosedDay(a.clinic.id, day);
  return json({ ok: true });
}
