// A patient who booked on an earlier day is reminded on the morning of the visit.
export const REMIND_FROM_HOUR = 6; // Indian time
/** How far ahead to look for tokens: the whole of today. */
export const REMIND_HOURS = 24;

const ist = (ms: number) => new Date(ms + 330 * 60000).toISOString();

export function reminderDue(t: { status: string; mobile: string | null; slot_at: string | null; created_at: string }, nowMs: number): boolean {
  if (t.status !== "waiting" || !t.mobile || !t.slot_at) return false;
  const slot = new Date(t.slot_at).getTime();
  const day = ist(slot).slice(0, 10);
  const now = ist(nowMs);
  // booked on the same day: the booking message has only just gone, no reminder
  return ist(new Date(t.created_at).getTime()).slice(0, 10) < day && now.slice(0, 10) === day && Number(now.slice(11, 13)) >= REMIND_FROM_HOUR && nowMs < slot;
}
