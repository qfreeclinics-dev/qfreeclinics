// What state is a clinic in? Used by the super admin screens and by the checks that stop bookings.
import type { ClinicRow } from "./types.ts";

export type ClinicState = "deleted" | "hold" | "pending" | "notstarted" | "expired" | "nosub" | "demo" | "active";
type PlanCols = Pick<ClinicRow, "status" | "plan" | "valid_from" | "valid_till" | "deleted_at" | "billing_type">;

/** One state for the admin list. The first rule that matches wins. */
export function clinicState(c: PlanCols, today: string): ClinicState {
  if (c.deleted_at) return "deleted";
  if (c.status === "suspended") return "hold";
  if (c.status === "pending") return "pending";
  if (c.valid_till && c.valid_till < today) return "expired";
  if (c.valid_from && c.valid_from > today) return "notstarted";
  if (c.plan === "demo") return "demo";
  // a paid clinic takes bookings only once its subscription (standard or per token) is set
  return c.billing_type ? "active" : "nosub";
}

/** Tokens can be taken: the clinic is live today (a demo counts as live while its dates last). */
export const isLive = (c: PlanCols, day: string): boolean => {
  const s = clinicState(c, day);
  return s === "active" || s === "demo";
};

/** Days from today to the end date: 0 = last day, negative = over, null = no end date. */
export function daysLeft(c: Pick<ClinicRow, "valid_till">, today: string): number | null {
  if (!c.valid_till) return null;
  return Math.round((Date.parse(c.valid_till + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
}

export interface Summary {
  total: number;
  active: number;
  demo: number;
  hold: number;
  expired: number;
  nosub: number;
  notstarted: number;
  pending: number;
  deleted: number;
  /** demo or paid clinics whose end date is within 7 days */
  endingSoon: number;
}

/** Counts for the admin home. `total` leaves out deleted clinics. */
export function summarize(list: PlanCols[], today: string): Summary {
  const s: Summary = { total: 0, active: 0, demo: 0, hold: 0, expired: 0, nosub: 0, notstarted: 0, pending: 0, deleted: 0, endingSoon: 0 };
  for (const c of list) {
    const st = clinicState(c, today);
    s[st]++;
    if (st !== "deleted") s.total++;
    const left = daysLeft(c, today);
    if ((st === "active" || st === "demo") && left !== null && left <= 7) s.endingSoon++;
  }
  return s;
}

/** Demo and plan dates: both optional for a paid plan; a demo needs both, and the end may not be before the start. */
export function checkDates(plan: "demo" | "paid", from: string | null, till: string | null): "ok" | "NEED_DEMO_DATES" | "BAD_DATES" {
  if (plan === "demo" && (!from || !till)) return "NEED_DEMO_DATES";
  if (from && till && till < from) return "BAD_DATES";
  return "ok";
}
