// A patient who picked their own time is reminded once, an hour before it. That replaces the "5 / 3 / 1 before you"
// alerts for them: the line moving early must not call somebody who booked for the evening.
export const REMIND_BEFORE_MIN = 60;

type Booked = { status: string; mobile: string | null; slot_at: string | null; created_at: string; auto_time?: boolean };

export function reminderDue(t: Booked, nowMs: number): boolean {
  // auto_time: the system gave the time, so that patient follows the live line instead
  if (t.status !== "waiting" || !t.mobile || !t.slot_at || t.auto_time) return false;
  const slot = new Date(t.slot_at).getTime();
  const from = slot - REMIND_BEFORE_MIN * 60000;
  // booked inside that hour: the booking message has only just gone
  return nowMs >= from && nowMs < slot && new Date(t.created_at).getTime() < from;
}

/** Did the patient pick this time themselves? Unknown (database not updated yet) counts as no. */
export const pickedOwnTime = (t: { slot_at?: string | null; auto_time?: boolean }) => Boolean(t.slot_at) && t.auto_time === false;

/** A break matters to a booked patient only when their time is within the hour after it; others are not disturbed. */
export const breakConcerns = (t: { slot_at?: string | null; auto_time?: boolean }, breakEndMs: number) =>
  !pickedOwnTime(t) || new Date(t.slot_at as string).getTime() <= breakEndMs + REMIND_BEFORE_MIN * 60000;
