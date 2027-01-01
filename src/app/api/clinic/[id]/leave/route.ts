import { clinicAccess } from "@/lib/access";
import { daysOfDoctor, insertLeave, leavesOfClinic, openTokensOn, staffOfClinic } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { LEAVE_HORIZON, cleanLeaveDays, cleanReason, takenLeaveDays } from "@/lib/leave";
import { tellOwners } from "@/lib/leaveOps";
import { addDays, todayIST } from "@/lib/time";

/**
 * Leave requests. The owner sees everybody's (and for a doctor's pending request, how many booked patients it would cancel).
 * A doctor or nurse sees only their own.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const boss = a.role === "owner" || a.role === "super";
  const rows = await leavesOfClinic(a.clinic.id, boss ? undefined : a.mobile);
  const today = todayIST();
  const requests = [];
  for (const r of rows) {
    let affected: number | null = null;
    if (boss && r.status === "pending" && r.role === "doctor" && r.doctor_id) {
      affected = 0;
      for (const day of r.days) if (day >= today) affected += (await openTokensOn(r.doctor_id, day)).length;
    }
    requests.push({ ...r, affected });
  }
  // a doctor's leave days however they were set: a request, "Finish for today" or the owner's calendar
  const off = a.role === "doctor" && a.doctorId ? (await daysOfDoctor(a.doctorId, today, addDays(today, LEAVE_HORIZON))).filter((x) => x.kind === "leave") : [];
  return json({ role: a.role, today, off: off.map((x) => ({ day: x.day, note: x.note })), requests, pending: rows.filter((r) => r.status === "pending").length });
}

/** A doctor or nurse asks for leave on one or more dates. It waits for the owner. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  if (a.role !== "doctor" && a.role !== "nurse") return fail("FORBIDDEN", 403);
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const days = cleanLeaveDays(body.days, todayIST());
  if (!days) return fail("INVALID_INPUT", 400, { field: "days" });
  const mine = await leavesOfClinic(a.clinic.id, a.mobile);
  if (mine.filter((r) => r.status === "pending").length >= 5) return fail("LIMIT_REACHED", 409);
  const taken = takenLeaveDays(mine);
  if (days.some((d) => taken.has(d))) return fail("LEAVE_OVERLAP", 409);
  const staff = (await staffOfClinic(a.clinic.id)).find((s) => s.mobile === a.mobile);
  const r = await insertLeave({
    clinic_id: a.clinic.id,
    mobile: a.mobile,
    role: a.role,
    doctor_id: a.role === "doctor" ? a.doctorId : null,
    name: staff?.name ?? (a.role === "doctor" ? "Doctor" : "Nurse"),
    days,
    reason: cleanReason(body.reason),
  });
  await tellOwners(a.clinic, r);
  return json({ ok: true, request: r });
}
