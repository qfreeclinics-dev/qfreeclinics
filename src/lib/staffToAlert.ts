import type { StaffRow } from "./db.ts";

/** The doctor who was booked, and the nurses of that doctor (no list = all doctors). Owners are not included. */
export function staffToAlert<T extends Pick<StaffRow, "mobile" | "role" | "doctor_id" | "doctor_ids" | "active" | "notify">>(staff: T[], doctorId: number, by: string | null): T[] {
  return staff.filter(
    (s) =>
      s.active && s.notify !== false && s.mobile !== by &&
      ((s.role === "doctor" && s.doctor_id === doctorId) || (s.role === "nurse" && (!s.doctor_ids || s.doctor_ids.includes(doctorId)))),
  );
}
