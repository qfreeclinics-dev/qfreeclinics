// Token numbers follow the time of the day, not the order of booking: the first slot is 1, the second 2, and so on.
// So 11:10 has a smaller number than 11:20 even when it was booked later, and a number never changes once given.
import { slotsFor, type Window } from "./slots.ts";

export interface Numbered {
  number: number;
  status: string;
}

/** Position (from 1) of a slot in the day's timetable, or null when it is not one of the day's slots. */
export function slotPosition(day: string, consult: number, windows: Window[], slotAt: string): number | null {
  const at = new Date(slotAt).getTime();
  const i = slotsFor(day, consult, windows, [], 0).findIndex((s) => new Date(s.at).getTime() === at);
  return i < 0 ? null : i + 1;
}

/** The waiting list counts on its own: stored as 10001, 10002 … so it never takes a number of the line, shown as W1, W2 … */
export const WAIT_BASE = 10000;
export const tokenNo = (n: number): number | string => (n > WAIT_BASE ? `W${n - WAIT_BASE}` : n);
export const nextWaitNumber = (todays: { number: number }[]): number => Math.max(WAIT_BASE, ...todays.map((t) => t.number)) + 1;

/**
 * The number a new token should carry. `current` is what it has now, `others` are the doctor's other tokens of the day.
 * A booked slot gets its position. A token without a slot (extra patient) comes after the last slot.
 */
export function wantedNumber(day: string, consult: number, windows: Window[], slotAt: string | null, current: number, others: Numbered[]): number {
  const line = others.filter((t) => t.number < WAIT_BASE);
  // the database counts on from the highest number, which may be one of the waiting list
  const mine = current < WAIT_BASE ? current : Math.max(0, ...line.map((t) => t.number)) + 1;
  const slots = slotsFor(day, consult, windows, [], 0).length;
  if (!slots) return mine; // no timetable: numbers simply count up
  const live = line.filter((t) => t.status !== "cancelled");
  const position = slotAt ? slotPosition(day, consult, windows, slotAt) : null;
  if (position === null) return Math.max(slots, ...live.map((t) => t.number)) + 1;
  // taken only when the timetable was changed during the day
  return live.some((t) => t.number === position) ? mine : position;
}

/** A cancelled token gives its number to whoever books that time again. It is kept aside as a negative value. */
export const releasedNumber = (id: number, number: number): number => -((id % 1_000_000) * 1000 + (number % 1000));
/** The number to show to people, also for a token that gave its number away. */
export const shownNumber = (number: number): number => (number < 0 ? -number % 1000 : number);
