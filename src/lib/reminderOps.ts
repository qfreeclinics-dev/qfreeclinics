import { doctorById, getClinic, notifiedTokens, tokensSlotSoon } from "./db.ts";
import { notify } from "./queueOps.ts";
import { REMIND_HOURS, reminderDue } from "./reminder.ts";

/** Sends the reminders that are due now. Safe to run again and again: a token that was reminded is skipped. */
export async function sendReminders(nowMs: number = Date.now()): Promise<number> {
  const due = (await tokensSlotSoon(nowMs, REMIND_HOURS)).filter((t) => reminderDue(t, nowMs));
  const done = await notifiedTokens("reminder", due.map((t) => t.id));
  let sent = 0;
  for (const t of due) {
    if (done.has(t.id)) continue;
    const c = await getClinic(t.clinic_id);
    const d = c?.status === "active" ? await doctorById(t.doctor_id) : null;
    if (!c || !d) continue;
    await notify(c, d, t, "reminder");
    sent++;
  }
  return sent;
}
