// Leave requests: what happens when a doctor or nurse asks, the owner decides, or the person cancels.
// Server only. The checks of dates live in leave.ts (tested without a database).
import { addNotification, daysOfDoctor, deleteSub, doctorById, doctorsOfClinic, openTokensOfClinicDay, openTokensOn, setDay, setLeaveDays, setLeaveStatus, leavesOfClinic, staffOfClinic, subsOfMobile, setCancelReason, updateDoctor } from "./db.ts";
import { futureDays, type LeaveRow } from "./leave.ts";
import { pushConfigured, sendPush } from "./push.ts";
import { applyAction, notify } from "./queueOps.ts";
import { todayIST, dmy } from "./time.ts";
import type { ClinicRow, DoctorRow } from "./types.ts";

export const dayText = dmy;
export const daysText = (days: string[]) => (days.length > 4 ? `${dayText(days[0])} to ${dayText(days[days.length - 1])} (${days.length} days)` : days.map(dayText).join(", "));

/** An in-app message (kept in the person's notification list) plus a web push when they allowed it. */
export async function tell(mobile: string, title: string, body: string, url: string): Promise<void> {
  try {
    await addNotification({ mobile, token_id: null, kind: "leave", title, body, url });
  } catch (e) {
    console.error("notification save failed", e);
  }
  if (!pushConfigured()) return;
  for (const s of await subsOfMobile(mobile)) {
    const r = await sendPush(s, { title, body, url, tag: `leave-${Date.now()}` });
    if (r === "gone") await deleteSub(s.endpoint);
  }
}

async function ownerMobiles(c: ClinicRow): Promise<string[]> {
  const owners = (await staffOfClinic(c.id)).filter((s) => s.role === "owner" && s.active).map((s) => s.mobile);
  return [...new Set([c.owner_mobile, ...owners])];
}

/** After a request is saved: the owner gets a message to approve or reject. */
export async function tellOwners(c: ClinicRow, r: LeaveRow): Promise<void> {
  const body = `${r.name} (${r.role}) asks leave: ${daysText(r.days)}${r.reason ? ". " + r.reason : ""}`;
  for (const m of await ownerMobiles(c)) await tell(m, c.name, body, `/clinic/${c.id}/leave`);
}

/** Approve: a doctor's dates become leave days and the patients booked on them are cancelled and told. */
export async function approveLeave(c: ClinicRow, r: LeaveRow, by: string, note: string | null): Promise<{ ok: true; cancelled: number } | { ok: false; error: string }> {
  // Claim first, so two owners pressing together cannot cancel the patients twice.
  if (!(await setLeaveStatus(r.id, "pending", { status: "approved", decided_by: by, decision_note: note }))) return { ok: false, error: "BAD_STATE" };
  let cancelled = 0;
  if (r.role === "doctor" && r.doctor_id) {
    const d = await doctorById(r.doctor_id);
    if (d) {
      for (const day of r.days) {
        await setDay(d.id, day, [{ kind: "leave", start_time: null, end_time: null, note: r.reason }]);
        for (const t of await openTokensOn(d.id, day)) {
          const x = await applyAction(c, d, "cancel", t.id);
          if (x.ok) {
            cancelled++;
            await setCancelReason(t.id, "Doctor on leave");
            await notify(c, d, { ...t, status: "cancelled" }, "leave");
          }
        }
      }
      await setLeaveStatus(r.id, "approved", { status: "approved", decided_by: by, decision_note: note, cancelled_tokens: cancelled }).catch(() => false);
    }
  }
  await tell(r.mobile, c.name, `Your leave ${daysText(r.days)} is approved${note ? ". " + note : ""}`, `/clinic/${c.id}/leave`);
  return { ok: true, cancelled };
}

export async function rejectLeave(c: ClinicRow, r: LeaveRow, by: string, note: string | null): Promise<boolean> {
  if (!(await setLeaveStatus(r.id, "pending", { status: "rejected", decided_by: by, decision_note: note }))) return false;
  await tell(r.mobile, c.name, `Your leave ${daysText(r.days)} was not approved${note ? ": " + note : ""}`, `/clinic/${c.id}/leave`);
  return true;
}

/**
 * The person cancels their own request. A pending one is simply dropped. An approved doctor leave frees its days that are still ahead
 * (patients already cancelled stay cancelled). Either way the owner is told.
 */
export async function cancelLeave(c: ClinicRow, r: LeaveRow, by: string): Promise<boolean> {
  const from = r.status;
  if (from !== "pending" && from !== "approved") return false;
  if (!(await setLeaveStatus(r.id, from, { status: "cancelled", decided_by: by }))) return false;
  if (from === "approved" && r.role === "doctor" && r.doctor_id) {
    const today = todayIST();
    for (const day of futureDays(r.days, today)) {
      const now = await daysOfDoctor(r.doctor_id, day, day);
      if (now.some((x) => x.kind === "leave")) await setDay(r.doctor_id, day, []);
    }
  }
  for (const m of await ownerMobiles(c)) await tell(m, c.name, `${r.name} cancelled the leave ${daysText(r.days)}`, `/clinic/${c.id}/leave`);
  return true;
}


/** The clinic is closed on these days: every open token of every doctor is cancelled and the patient is told. Returns how many. */
export async function closeDays(c: ClinicRow, days: string[]): Promise<number> {
  const doctors = await doctorsOfClinic(c.id);
  let cancelled = 0;
  for (const day of days) {
    for (const t of await openTokensOfClinicDay(c.id, day)) {
      const d = doctors.find((x) => x.id === t.doctor_id);
      if (!d) continue;
      const x = await applyAction(c, d, "cancel", t.id);
      if (x.ok) {
        cancelled++;
        await setCancelReason(t.id, "Clinic closed");
        await notify(c, d, { ...t, status: "cancelled" }, "closed");
      }
    }
  }
  return cancelled;
}

/**
 * Emergency: the doctor sees nobody else today. No more slots for today, the queue is closed, and everybody still waiting
 * is cancelled and told why. The patient who is inside stays. Returns how many were cancelled.
 */
export async function finishDay(c: ClinicRow, d: DoctorRow, reason: string): Promise<number> {
  const today = todayIST();
  if (!(await daysOfDoctor(d.id, today, today)).some((x) => x.kind === "leave")) await setDay(d.id, today, [{ kind: "leave", start_time: null, end_time: null, note: reason }]);
  await updateDoctor(d.id, { queue_state: "closed" });
  let cancelled = 0;
  for (const t of await openTokensOn(d.id, today)) {
    if (t.status === "serving") continue;
    const x = await applyAction(c, d, "cancel", t.id);
    if (!x.ok) continue;
    cancelled++;
    await setCancelReason(t.id, reason);
    await notify(c, d, { ...t, status: "cancelled" }, "finished", undefined, { reason });
  }
  return cancelled;
}

/**
 * Today's leave is cancelled, however it was set (request, "Finish for today" or the calendar): booking opens again.
 * Special hours of today stay. Patients already cancelled stay cancelled. The owner is told. false = not on leave today.
 */
export async function resumeToday(c: ClinicRow, d: DoctorRow, by: string): Promise<boolean> {
  const today = todayIST();
  const rows = await daysOfDoctor(d.id, today, today);
  if (!rows.some((x) => x.kind === "leave")) return false;
  await setDay(d.id, today, rows.filter((x) => x.kind !== "leave").map(({ kind, start_time, end_time, note }) => ({ kind, start_time, end_time, note })));
  await updateDoctor(d.id, { queue_state: "open" });
  // an approved request must not go on showing today as leave
  for (const r of await leavesOfClinic(c.id)) {
    if (r.status !== "approved" || r.doctor_id !== d.id || !r.days.includes(today)) continue;
    const rest = r.days.filter((x) => x !== today);
    if (rest.length) await setLeaveDays(r.id, rest);
    else await setLeaveStatus(r.id, "approved", { status: "cancelled", decided_by: by });
  }
  for (const m of await ownerMobiles(c)) if (m !== by) await tell(m, c.name, `Today's leave of ${d.name} is cancelled. Booking is open again.`, `/clinic/${c.id}/leave`);
  return true;
}
