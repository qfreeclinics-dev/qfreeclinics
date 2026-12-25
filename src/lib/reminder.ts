// A patient who booked on an earlier day is reminded this long before the booked time.
export const REMIND_HOURS = 5;

const istDay = (ms: number) => new Date(ms + 330 * 60000).toISOString().slice(0, 10);

export function reminderDue(t: { status: string; mobile: string | null; slot_at: string | null; created_at: string }, nowMs: number): boolean {
  if (t.status !== "waiting" || !t.mobile || !t.slot_at) return false;
  const slot = new Date(t.slot_at).getTime();
  const made = new Date(t.created_at).getTime();
  const from = slot - REMIND_HOURS * 3_600_000;
  // booked on the same day, or so late that the booking message has only just gone: no reminder
  return istDay(made) < istDay(slot) && made < from && nowMs >= from && nowMs < slot;
}
