// Leave requests: checking the dates a doctor or nurse picked, and small helpers for showing them.
import { addDays } from "./time.ts";

export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";
export const MAX_LEAVE_DAYS = 31;
/** Leave can be asked this many days ahead. */
export const LEAVE_HORIZON = 120;

export interface LeaveRow {
  id: number;
  clinic_id: number;
  mobile: string;
  role: "doctor" | "nurse";
  doctor_id: number | null;
  name: string;
  days: string[];
  reason: string | null;
  status: LeaveStatus;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  cancelled_tokens: number;
  created_at: string;
}

const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** The picked dates: sorted, no repeats, from today to 120 days ahead, at most 31. Returns null when anything is wrong. */
export function cleanLeaveDays(raw: unknown, today: string): string[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_LEAVE_DAYS * 2) return null;
  const set = new Set<string>();
  for (const d of raw) {
    if (!isDay(d)) return null;
    if (d < today || d > addDays(today, LEAVE_HORIZON)) return null;
    set.add(d);
  }
  const days = [...set].sort();
  return days.length <= MAX_LEAVE_DAYS ? days : null;
}

export const cleanReason = (raw: unknown): string | null => (typeof raw === "string" && raw.trim() ? raw.trim().replace(/[<>]/g, "").slice(0, 120) : null);

/** Dates of this person that are already waiting for a decision or already approved. A new request may not repeat them. */
export function takenLeaveDays(rows: Pick<LeaveRow, "status" | "days">[]): Set<string> {
  const s = new Set<string>();
  for (const r of rows) if (r.status === "pending" || r.status === "approved") for (const d of r.days) s.add(d);
  return s;
}

/** "2026-12-24, 2026-12-25, 2026-12-30" -> [["2026-12-24","2026-12-25"],["2026-12-30"]] (runs of consecutive days). */
export function dayRuns(days: string[]): string[][] {
  const out: string[][] = [];
  for (const d of [...days].sort()) {
    const last = out[out.length - 1];
    if (last && addDays(last[last.length - 1], 1) === d) last.push(d);
    else out.push([d]);
  }
  return out;
}

/** Days of an approved leave that are still ahead (today counts): the ones a cancel can still free. */
export const futureDays = (days: string[], today: string): string[] => days.filter((d) => d >= today);

/** How far ahead the clinic's own staff may look and book. The patient limit (below) does not apply to them. */
export const STAFF_BOOK_DAYS = 90;

/** How far ahead patients may book: 0..60 days, 14 when unset. */
export const bookingWindow = (advance: number | null | undefined): number => (Number.isInteger(advance) && (advance as number) >= 0 && (advance as number) <= 60 ? (advance as number) : 14);
