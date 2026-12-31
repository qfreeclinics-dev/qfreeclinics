// "No time picked" (and walk-in): the patient gets the next free slot of today. Pure rules, no database, all in Indian time.
import { estimateWaitMinutes } from "./queue.ts";
import { hhmm, istParts, slotsFor, type Window } from "./slots.ts";

export interface JoinPlan {
  /** The slot given to the patient (ISO). */
  from: string;
  /** Patients waiting who go before that slot. */
  ahead: number;
  /** About when they will be seen (ISO): the slot time, or later when the doctor is behind. */
  eta: string;
}

export interface JoinInput {
  day: string;
  windows: Window[];
  consult: number;
  bookedAt: string[];
  /** Line times of the patients still waiting. */
  waitingTs: string[];
  serving: boolean;
  avg: number;
  /** A short break, when one is running or planned: no slot is given inside it. */
  brk?: { from: number; until: number } | null;
  breakMinutes?: number;
  nowMs: number;
  /** Minutes of notice needed. Negative = a slot that has just started may still be given (the patient is at the desk). */
  leadMin: number;
}

/** null when there is no free slot left today. */
export function planJoin(i: JoinInput): JoinPlan | null {
  const slot = slotsFor(i.day, i.consult, i.windows, i.bookedAt, i.nowMs, i.leadMin).find((s) => {
    if (!s.free) return false;
    const start = new Date(s.at).getTime();
    return !i.brk || start >= i.brk.until || start + i.consult * 60000 <= i.brk.from;
  });
  if (!slot) return null;
  const at = new Date(slot.at).getTime();
  const ahead = i.waitingTs.filter((t) => new Date(t).getTime() <= at).length;
  const line = i.nowMs + estimateWaitMinutes(ahead, i.avg, i.serving, i.breakMinutes ?? 0) * 60000;
  return { from: new Date(at).toISOString(), ahead, eta: new Date(Math.max(at, line)).toISOString() };
}

/** One single-slot window for each of these times, so a plan can be limited to them. */
export const slotWindows = (day: string, consult: number, times: string[]): Window[] =>
  times.flatMap((iso) => {
    const p = istParts(new Date(iso).toISOString());
    return p.day === day ? [{ start: hhmm(p.time), end: hhmm(p.time) + consult, step: consult }] : [];
  });

/**
 * When no slot is left in the timetable (a cancelled time has already passed, say), a booking without a picked time
 * goes after the last slot, one such place for each cancelled time not booked again. `freed` are those times.
 */
export function afterLastSlot(i: Pick<JoinInput, "day" | "windows" | "consult" | "bookedAt" | "nowMs">, freed: string[]): Window | null {
  if (!i.windows.length) return null;
  const end = Math.max(...i.windows.map((w) => w.end));
  const minutes = (iso: string) => {
    const p = istParts(new Date(iso).toISOString());
    return p.day === i.day ? hhmm(p.time) : 0;
  };
  const given = i.bookedAt.map(minutes).filter((m) => m >= end);
  const count = freed.length - given.length;
  if (count < 1) return null;
  const now = istParts(new Date(i.nowMs).toISOString());
  const soonest = now.day === i.day ? Math.ceil((hhmm(now.time) + 5) / 5) * 5 : 0;
  const start = Math.max(end, soonest, ...given.map((m) => m + i.consult));
  const stop = Math.min(start + count * i.consult, 24 * 60 - 1);
  return stop - start >= i.consult ? { start, end: stop, step: i.consult } : null;
}
