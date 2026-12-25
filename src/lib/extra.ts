// Extra tokens a clinic adds near the end of a day: `count` slots, `step` minutes apart, starting at `from`.
import { fmt, hhmm, type Window } from "./slots.ts";

export interface ExtraSlots {
  day: string;
  from: string;
  count: number;
  step: number;
}

export const extraWindows = (list: ExtraSlots[], day: string): Window[] =>
  list.filter((x) => x.day === day).map((x) => ({ start: hhmm(x.from), end: hhmm(x.from) + x.count * x.step, step: x.step }));

export const extraCount = (list: ExtraSlots[], day: string): number => list.reduce((n, x) => (x.day === day ? n + x.count : n), 0);

/** The new block starts after the day's last window, or now (rounded up to 5 minutes) if that is later. null when it would pass midnight. */
export function planExtra(day: string, windows: Window[], nowMinutes: number, count: number, step: number): ExtraSlots | null {
  const from = Math.max(Math.ceil((nowMinutes + 1) / 5) * 5, ...windows.map((w) => w.end));
  return from + count * step > 24 * 60 - 1 ? null : { day, from: fmt(from), count, step };
}
