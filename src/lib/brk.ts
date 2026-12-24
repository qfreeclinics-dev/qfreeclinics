// A short break of a doctor today (an important phone call, an emergency patient). Tokens wait; estimates move.
import { todayIST } from "./time.ts";

export const MAX_BREAK_MINUTES = 240;
const IST_MS = 330 * 60000;

/** "HH:MM" today (Indian time) as epoch milliseconds, or null when it is not a time. */
export function todayAt(hhmm: unknown, nowMs: number): number | null {
  if (typeof hhmm !== "string") return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) return null;
  return Date.parse(`${todayIST(nowMs)}T${hhmm}:00+05:30`);
}

export type BreakPlan = { from: string; until: string; minutes: number };

/**
 * `from` empty = now. A start in the past is moved to now. The end must be after the start and after now, the same day,
 * and not more than 4 hours long. Returns null when it does not fit.
 */
export function planBreak(fromText: unknown, toText: unknown, nowMs: number): BreakPlan | null {
  const to = todayAt(toText, nowMs);
  if (to === null) return null;
  let from = fromText === undefined || fromText === null || fromText === "" ? nowMs : todayAt(fromText, nowMs);
  if (from === null) return null;
  if (from < nowMs) from = nowMs;
  if (to <= from) return null;
  const minutes = Math.round((to - from) / 60000);
  if (minutes < 1 || minutes > MAX_BREAK_MINUTES) return null;
  // same Indian day only
  if (new Date(to + IST_MS).toISOString().slice(0, 10) !== todayIST(nowMs)) return null;
  return { from: new Date(from).toISOString(), until: new Date(to).toISOString(), minutes };
}

interface BreakCols {
  break_from: string | null;
  break_until: string | null;
}

/** Minutes of break still to come (running or planned): this is the delay patients can expect. 0 when there is none. */
export function breakMinutesLeft(d: BreakCols, nowMs: number): number {
  if (!d.break_from || !d.break_until) return 0;
  const until = new Date(d.break_until).getTime();
  if (until <= nowMs) return 0;
  const from = Math.max(new Date(d.break_from).getTime(), nowMs);
  return Math.max(0, Math.ceil((until - from) / 60000));
}

/** The doctor is on the break right now. */
export const breakActive = (d: BreakCols, nowMs: number): boolean =>
  Boolean(d.break_from && d.break_until && new Date(d.break_from).getTime() <= nowMs && nowMs < new Date(d.break_until).getTime());
