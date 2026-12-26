import type { StaffRow } from "./db.ts";

/**
 * The owner, the doctor who was booked, and the nurses of that doctor (no list = all doctors).
 * A booking made by the clinic's own owner, doctor or nurse (`by`) alerts nobody: the clinic made it itself.
 */
export function staffToAlert<T extends Pick<StaffRow, "mobile" | "role" | "doctor_id" | "doctor_ids" | "active" | "notify">>(staff: T[], doctorId: number, by: string | null): T[] {
  if (staff.some((s) => s.mobile === by)) return [];
  return staff.filter(
    (s) =>
      s.active && s.notify !== false &&
      (s.role === "owner" ||
        (s.role === "doctor" && s.doctor_id === doctorId) || (s.role === "nurse" && (!s.doctor_ids || s.doctor_ids.includes(doctorId)))),
  );
}
