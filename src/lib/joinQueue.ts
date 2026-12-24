// "No time picked" (and walk-in): the patient gets the next free slot of today. Pure rules, no database, all in Indian time.
import { estimateWaitMinutes } from "./queue.ts";
import { slotsFor, type Window } from "./slots.ts";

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
