import { cached } from "./cache.ts";
import { hoursOfDoctor, daysOfDoctor } from "./db.ts";
import type { DoctorRow, TokenRow } from "./types.ts";
import { type ExtraSlots, extraWindows, extraCount } from "./extra.ts";
import { windowsFor, slotsFor, dayKind } from "./slots.ts";
import { countsToLimit } from "./queue.ts";

/** Tokens that can still be booked today. null when the doctor has no session today. */
export async function slotsLeft(d: DoctorRow, tokens: TokenRow[], extra: ExtraSlots[], day: string): Promise<number | null> {
  // the timetable rarely changes and this screen asks often
  const [hours, days] = await cached(`hours:${d.id}:${day}`, 60_000, () => Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, day, day)]));
  const windows = [...windowsFor(day, hours, days), ...extraWindows(extra, day)];
  if (!d.active || dayKind(day, hours, days) === "leave" || !windows.length) return null;
  const live = tokens.filter((t) => t.status !== "cancelled");
  const booked = live.flatMap((t) => (t.slot_at ? [t.slot_at] : []));
  const free = slotsFor(day, d.consult_minutes, windows, booked, Date.now()).filter((s) => s.free).length;
  return Math.max(0, Math.min(free, d.max_per_day + extraCount(extra, day) - tokens.filter(countsToLimit).length));
}
