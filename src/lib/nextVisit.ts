// "Next visit": the rules, with no database in them.
import { addDays } from "./time.ts";

export interface NextVisit {
  id: number;
  clinic_id: number;
  doctor_id: number;
  mobile: string | null;
  name: string;
  due_on: string;
  reason: string | null;
  created_by: "staff" | "patient";
  created_at: string;
}

/** A token that may answer a next visit. */
export interface VisitToken {
  mobile: string | null;
  name: string;
  day: string;
  created_at: string;
}

export const VISIT_REASONS = ["Check-up", "Review", "Scan", "Vaccine", "Test", "Dressing"];
export const WHEN = ["1w", "2w", "1m"] as const;
export type When = (typeof WHEN)[number];

export function dueAfter(today: string, when: When): string {
  if (when !== "1m") return addDays(today, when === "1w" ? 7 : 14);
  const [y, m, d] = today.split("-").map(Number);
  // 31 January + 1 month is the end of February, not March
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}

export const validDue = (day: unknown, today: string): string | null =>
  typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) && day > today && day <= addDays(today, 365) ? day : null;

const same = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, " ") === b.trim().toLowerCase().replace(/\s+/g, " ");

/** Booked: the same person took a token, after the visit was noted, within a week of its date. */
export const isBooked = (v: NextVisit, tokens: VisitToken[]): boolean =>
  tokens.some((t) => t.mobile === v.mobile && v.mobile !== null && same(t.name, v.name) && t.created_at > v.created_at && t.day >= addDays(v.due_on, -7) && t.day <= addDays(v.due_on, 7));

export type Bucket = "week" | "later" | "missed" | null;
/** Which tab of the clinic's list a visit is on. A booked one whose date has passed is finished business. */
export function bucketOf(due: string, booked: boolean, today: string): Bucket {
  if (due < today) return booked ? null : "missed";
  return due <= addDays(today, 7) ? "week" : "later";
}

/** Which reminder is due today: two days ahead, or on the day. */
export const reminderOn = (due: string, today: string): "before" | "day" | null => (due === today ? "day" : due === addDays(today, 2) ? "before" : null);
