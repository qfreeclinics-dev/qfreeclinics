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

/**
 * `count` new times that carry on after the last token of the day, `step` (the doctor's usual gap) apart; never in
 * between the booked ones. If that is already past, they start from now with 5 minutes of notice.
 * A time the day already has is stepped over. Each one is its own block. null when they would pass midnight.
 */
export function planExtra(day: string, windows: Window[], taken: number[], nowMinutes: number, count: number, step: number): ExtraSlots[] | null {
  const used = new Set(taken);
  for (const w of windows) for (let m = w.start; m + (w.step ?? step) <= w.end; m += w.step ?? step) used.add(m);
  const out: ExtraSlots[] = [];
  const afterLast = taken.length ? Math.max(...taken) + step : 0;
  for (let m = Math.max(afterLast, Math.ceil((nowMinutes + 5) / 5) * 5); out.length < count; m += step) {
    if (m + step > 24 * 60 - 1) return null;
    if (!used.has(m)) out.push({ day, from: fmt(m), count: 1, step });
  }
  return out;
}
