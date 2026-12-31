import { doctorById, getClinic, tokensOfDoctorDay, tokensSlotSoon } from "./db.ts";
import { remind } from "./queueOps.ts";
import { REMIND_BEFORE_MIN, reminderDue } from "./reminder.ts";
import { todayIST } from "./time.ts";

/** Sends the reminders that are due now. Safe to run again and again: a token that was reminded is skipped. */
export async function sendReminders(nowMs: number = Date.now()): Promise<number> {
  const due = (await tokensSlotSoon(nowMs, REMIND_BEFORE_MIN / 60)).filter((t) => reminderDue(t, nowMs));
  let sent = 0;
  for (const t of due) {
    const c = await getClinic(t.clinic_id);
    const d = c?.status === "active" ? await doctorById(t.doctor_id) : null;
    if (!c || !d) continue;
    // one patient's failure must not stop the others
    try {
      if (await remind(c, d, t, await tokensOfDoctorDay(d.id, todayIST()), nowMs)) sent++;
    } catch (e) {
      console.error("reminder failed", t.id, e);
    }
  }
  return sent;
}
