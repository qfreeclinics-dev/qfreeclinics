import { addNotification, closedDaysOf, daysOfDoctor, deleteSub, doctorById, getClinic, hoursOfDoctor, subsOfMobile } from "./db.ts";
import { nextVisitOn } from "./extrasOps.ts";
import { reminderOn } from "./nextVisit.ts";
import { bookedVisits, claimReminder, visitsDueOn } from "./nextVisitDb.ts";
import { clinicIcon, pushConfigured, sendPush } from "./push.ts";
import { dayKind } from "./slots.ts";
import { addDays, dmy, todayIST } from "./time.ts";

/** Can the doctor be seen on that day? Used for the warning while picking a date, and in the reminder. */
export async function dayState(clinicId: number, doctorId: number, day: string): Promise<"ok" | "closed" | "leave" | "off"> {
  if ((await closedDaysOf(clinicId, day, day)).length) return "closed";
  const [hours, days] = await Promise.all([hoursOfDoctor(doctorId), daysOfDoctor(doctorId, day, day)]);
  const kind = dayKind(day, hours, days);
  return kind === "leave" ? "leave" : kind === "off" && hours.length ? "off" : "ok";
}

/** Two days ahead and on the day, from 6 in the morning. Safe to run again and again. Says nothing about the reason. */
export async function sendVisitReminders(nowMs: number = Date.now()): Promise<number> {
  if (new Date(nowMs + 330 * 60000).getUTCHours() < 6) return 0;
  const today = todayIST(nowMs);
  const due = await visitsDueOn([today, addDays(today, 2)]);
  let sent = 0;
  for (const v of due ?? []) {
    // one patient's failure must not stop the others
    try {
      const kind = reminderOn(v.due_on, today);
      const c = await getClinic(v.clinic_id);
      if (!kind || !v.mobile || c?.status !== "active" || !(await doctorById(v.doctor_id))) continue;
      if (!(await nextVisitOn(c.id))) continue;
      if ((await bookedVisits(c.id, [v])).has(v.id)) continue;
      if (!(await claimReminder(v.id, kind === "day" ? "reminded_day_at" : "reminded_before_at"))) continue;
      const when = kind === "day" ? "today" : `on ${dmy(v.due_on)}`;
      const body = (await dayState(c.id, v.doctor_id, v.due_on)) === "ok"
        ? `Your next visit is ${when}. Book your token.`
        : `Your next visit is ${when}, but the doctor is not available. Please pick another date.`;
      const url = `/next-visits?c=${c.slug}`;
      await addNotification({ mobile: v.mobile, token_id: null, kind: "next_visit", title: c.name, body, url });
      if (pushConfigured()) {
        for (const s of await subsOfMobile(v.mobile)) {
          if ((await sendPush(s, { title: c.name, body, url, tag: `visit-${v.id}`, icon: clinicIcon(c) })) === "gone") await deleteSub(s.endpoint);
        }
      }
      sent++;
    } catch (e) {
      console.error("visit reminder failed", v.id, e);
    }
  }
  return sent;
}
