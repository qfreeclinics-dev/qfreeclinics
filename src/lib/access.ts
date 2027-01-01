import { clinicsByIds, getClinic, getDoctor, staffOfClinic, staffOfMobile } from "./db.ts";
import { fail } from "./http.ts";
import { noteSeen } from "./lastSeen.ts";
import { getSession } from "./session.ts";
import type { ClinicRow, DoctorRow } from "./types.ts";

export const superMobiles = (): string[] => (process.env.SUPER_ADMIN_MOBILES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const isSuper = (mobile: string) => superMobiles().includes(mobile);

/** Staff (owner, nurse, doctor) whose every clinic was deleted may not log in. */
export async function onlyDeletedClinics(mobile: string): Promise<boolean> {
  if (isSuper(mobile)) return false;
  const staff = await staffOfMobile(mobile);
  if (!staff.length) return false;
  // clinicsByIds leaves deleted clinics out
  return (await clinicsByIds(staff.map((s) => s.clinic_id))).length === 0;
}

export type Role = "owner" | "nurse" | "doctor" | "super";
export type Access = { ok: true; mobile: string; role: Role; clinic: ClinicRow; doctorId: number | null; allowed: number[] | null } | { ok: false; res: Response };

/**
 * Logged in, and either the super admin or on this clinic's staff list.
 * A nurse over the plan limit (inactive) is treated like a stranger. `ownerOnly` also lets the super admin in.
 */
export async function clinicAccess(req: Request, idText: string, ownerOnly = false): Promise<Access> {
  const s = await getSession(req);
  if (!s) return { ok: false, res: fail("LOGIN_REQUIRED", 401) };
  const id = Number(idText);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, res: fail("NOT_FOUND", 404) };
  // a login made on one clinic's page does not open another clinic
  if (s.clinicId && s.clinicId !== id && !isSuper(s.mobile)) return { ok: false, res: fail("NOT_FOUND", 404) };
  const clinic = await getClinic(id);
  if (!clinic) return { ok: false, res: fail("NOT_FOUND", 404) };
  let role: Role | null = isSuper(s.mobile) ? "super" : null;
  let doctorId: number | null = null;
  let allowed: number[] | null = null; // a nurse who handles only some doctors
  if (!role) {
    const mine = (await staffOfClinic(id)).find((x) => x.mobile === s.mobile);
    if (mine && !mine.active) return { ok: false, res: fail("STAFF_INACTIVE", 403) };
    role = mine ? mine.role : null;
    if (mine?.role === "nurse" && mine.doctor_ids) allowed = mine.doctor_ids;
    if (mine?.role === "doctor") {
      // A doctor who is over the plan limit or removed cannot log in to the clinic screens.
      const d = mine.doctor_id ? await getDoctor(id, mine.doctor_id) : null;
      if (!d || !d.active) return { ok: false, res: fail("STAFF_INACTIVE", 403) };
      doctorId = d.id;
    }
  }
  // Same answer for "no such clinic" and "not yours", so ids cannot be probed.
  if (!role) return { ok: false, res: fail("NOT_FOUND", 404) };
  if (ownerOnly && role !== "owner" && role !== "super") return { ok: false, res: fail("FORBIDDEN", 403) };
  if (role !== "super") await noteSeen(clinic.id, role, s.mobile);
  return { ok: true, mobile: s.mobile, role, clinic, doctorId, allowed };
}

export async function doctorOf(clinicId: number, idText: unknown): Promise<DoctorRow | null> {
  const id = Number(idText);
  return Number.isInteger(id) && id > 0 ? getDoctor(clinicId, id) : null;
}

/**
 * The doctor a request is about. A doctor-login may only work on their own queue; everybody else may pick any doctor of the clinic.
 * With no doctor given a doctor-login gets their own and others get null (the caller decides the default).
 */
export async function pickDoctor(a: { clinic: ClinicRow; doctorId: number | null; allowed?: number[] | null }, raw: unknown): Promise<DoctorRow | null> {
  if (a.doctorId !== null) {
    if (raw !== undefined && raw !== null && raw !== "" && Number(raw) !== a.doctorId) return null;
    return getDoctor(a.clinic.id, a.doctorId);
  }
  const d = await doctorOf(a.clinic.id, raw);
  if (d && a.allowed && !a.allowed.includes(d.id)) return null; // this nurse does not handle that doctor
  return d;
}

export async function superAccess(req: Request): Promise<{ ok: true; mobile: string } | { ok: false; res: Response }> {
  const s = await getSession(req);
  if (!s) return { ok: false, res: fail("LOGIN_REQUIRED", 401) };
  if (!isSuper(s.mobile)) return { ok: false, res: fail("FORBIDDEN", 403) };
  return { ok: true, mobile: s.mobile };
}

/**
 * Access to one doctor's own settings (timetable, leaves, details): the owner / super admin for any doctor,
 * a doctor-login only for their own record. `self` is true for the doctor-login, who may not touch name, fee, login number or removal.
 */
export async function doctorEditAccess(req: Request, idText: string, didText: string): Promise<(Access & { ok: true; self: boolean }) | { ok: false; res: Response }> {
  const a = await clinicAccess(req, idText, false);
  if (!a.ok) return a;
  if (a.role === "owner" || a.role === "super") return { ...a, self: false };
  if (a.role === "doctor" && a.doctorId !== null && Number(didText) === a.doctorId) return { ...a, self: true };
  return { ok: false, res: fail("FORBIDDEN", 403) };
}
