// Everybody with a booked time is reminded once, 1½ hours before it, so there is time to get ready and travel.
// For who picked their own time it replaces the "5 / 3 / 1 before you" alerts: they are expected at that time.
export const REMIND_BEFORE_MIN = 90;

type Booked = { status: string; mobile: string | null; slot_at: string | null; created_at: string; auto_time?: boolean };

export function reminderDue(t: Booked, nowMs: number): boolean {
  if (t.status !== "waiting" || !t.mobile || !t.slot_at) return false;
  const slot = new Date(t.slot_at).getTime();
  const from = slot - REMIND_BEFORE_MIN * 60000;
  // booked inside that time: the booking message has only just gone
  return nowMs >= from && nowMs < slot && new Date(t.created_at).getTime() < from;
}

/** Did the patient pick this time themselves? Unknown (database not updated yet) counts as no. */
export const pickedOwnTime = (t: { slot_at?: string | null; auto_time?: boolean }) => Boolean(t.slot_at) && t.auto_time === false;

/**
 * Their time is still far away. However early the line is moving (a morning session that finished before the lunch break,
 * say), nobody is asked to come more than this long before their booked time.
 */
export const EARLY_CALL_MAX_MIN = REMIND_BEFORE_MIN;
export const farFromSlot = (slotAt: string | null | undefined, nowMs: number) => Boolean(slotAt) && new Date(slotAt as string).getTime() - nowMs > EARLY_CALL_MAX_MIN * 60000;

/** A break matters to a booked patient only when their time is within the hour after it; others are not disturbed. */
export const breakConcerns = (t: { slot_at?: string | null; auto_time?: boolean }, breakEndMs: number) =>
  !pickedOwnTime(t) || new Date(t.slot_at as string).getTime() <= breakEndMs + REMIND_BEFORE_MIN * 60000;
