// Tiny Supabase REST client (no SDK). Server side only: it uses the secret / service role key.
import type { QTok } from "./queue.ts";
import { joinPincode, splitPincode } from "./pincode.ts";
import { todayIST } from "./time.ts";
import type { PaymentRow } from "./billing.ts";
import type { LeaveRow, LeaveStatus } from "./leave.ts";
import type { ClinicRow, DayRow, DoctorRow, Gender, HourRow, TokenRow } from "./types.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
/** The old service_role key is a JWT and goes in the Authorization header too. The new secret key (sb_secret_...) goes in the apikey header only. */
const bearer = (): Record<string, string> => (key && !key.startsWith("sb_") ? { Authorization: "Bearer " + key } : {});

export const dbEnabled = () => Boolean(url && key);

export class DbError extends Error {
  status: number;
  body: string;
  constructor(status: number, body: string) {
    super(`Supabase ${status}: ${body}`);
    this.status = status;
    this.body = body;
  }
}

export async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    cache: "no-store",
    ...init,
    headers: {
      apikey: key as string,
      ...bearer(),
      "Content-Type": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  if (!res.ok) throw new DbError(res.status, await res.text());
  return res;
}

const q = encodeURIComponent;
const REPR = { Prefer: "return=representation" };

/** Calls one of the atomic SQL functions (issue_token, call_token, token_action). */
export async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await rest(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
  return (await res.json()) as T;
}

// ---------- login ----------
export interface OtpRow {
  mobile: string;
  code_hash: string;
  expires_at: string;
  attempts: number;
}

export async function putOtp(mobile: string, code_hash: string, expires_at: string): Promise<void> {
  await rest("otps", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ mobile, code_hash, expires_at, attempts: 0 }),
  });
}

export async function getOtp(mobile: string): Promise<OtpRow | null> {
  const res = await rest(`otps?mobile=eq.${q(mobile)}&limit=1`);
  return ((await res.json()) as OtpRow[])[0] ?? null;
}

export async function bumpOtp(mobile: string, attempts: number): Promise<void> {
  await rest(`otps?mobile=eq.${q(mobile)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ attempts }) });
}

export async function deleteOtp(mobile: string): Promise<void> {
  if (!dbEnabled()) return;
  await rest(`otps?mobile=eq.${q(mobile)}`, { method: "DELETE" });
}

export interface UserRow {
  mobile: string;
  name: string | null;
}

export async function upsertUser(mobile: string): Promise<UserRow | null> {
  if (!dbEnabled()) return null;
  await rest("users?on_conflict=mobile", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ mobile }),
  });
  const res = await rest(`users?mobile=eq.${q(mobile)}&select=mobile,name&limit=1`);
  return ((await res.json()) as UserRow[])[0] ?? null;
}

// ---------- clinics ----------
// Every column except the logo image, which is big and is read only by the logo route.
const CLINIC_COLS = "id,slug,name,address,district,state,phone,phone2,landline,landline2,hours_text,owner_mobile,status,max_doctors,max_nurses,patient_login,advance_days,valid_till,valid_from,billing_type,billing_rate,plan,deleted_at,logo_version,created_at";

// A database made before pincodes has no such column until the line in supabase/schema.sql is run. Until then the
// PIN code is kept inside the address (lib/pincode.ts). Only a "yes" is remembered, so no restart is needed after.
/** Columns added later are used only once the database has them (see the end of supabase/schema.sql). */
const found = new Set<string>();
async function hasColumn(table: string, column: string): Promise<boolean> {
  const k = `${table}.${column}`;
  if (!found.has(k) && (await rest(`${table}?select=${column}&limit=1`).then(() => true, () => false))) found.add(k);
  return found.has(k);
}
const staffCols = async () => STAFF_COLS + ((await hasColumn("clinic_staff", "gender")) ? ",gender" : "") + ((await hasColumn("clinic_staff", "notify")) ? ",notify" : "");
const waitCol = async () => ((await hasColumn("tokens", "waitlist")) ? ",waitlist" : "");
const autoCol = async () => ((await hasColumn("tokens", "auto_time")) ? ",auto_time" : "");
const tokenCols = async () => TOKEN_COLS + (await autoCol()) + ((await hasColumn("tokens", "cancel_reason")) ? ",cancel_reason" : "") + (await waitCol());
async function doctorRow(row: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!("gender" in row) || (await hasColumn("doctors", "gender"))) return row;
  const { gender: _, ...other } = row;
  return other;
}

let pincodeColumn = false;
async function hasPincode(): Promise<boolean> {
  if (!pincodeColumn) pincodeColumn = await rest("clinics?select=pincode&limit=1").then(() => true, () => false);
  return pincodeColumn;
}
const clinicCols = async () => ((await hasPincode()) ? CLINIC_COLS + ",pincode" : CLINIC_COLS);
const clinicRows = async (res: Response) => ((await res.json()) as ClinicRow[]).map(splitPincode);

export async function getClinicBySlug(slug: string): Promise<ClinicRow | null> {
  const res = await rest(`clinics?slug=eq.${q(slug)}&deleted_at=is.null&select=${await clinicCols()}&limit=1`);
  return (await clinicRows(res))[0] ?? null;
}

/** A deleted clinic is "not found" for everybody except the super admin (`withDeleted`). */
export async function getClinic(id: number, withDeleted = false): Promise<ClinicRow | null> {
  const res = await rest(`clinics?id=eq.${id}${withDeleted ? "" : "&deleted_at=is.null"}&select=${await clinicCols()}&limit=1`);
  return (await clinicRows(res))[0] ?? null;
}

export async function listClinics(withDeleted = false): Promise<ClinicRow[]> {
  return (await pagedAll<ClinicRow>(`clinics?${withDeleted ? "" : "deleted_at=is.null&"}select=${await clinicCols()}&order=created_at.desc,id.desc`)).map(splitPincode);
}

/** Reads every row of a query in pages of 1000, so a long list is never cut off silently. */
async function pagedAll<T>(path: string, max = 200000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const res = await rest(`${path}&limit=1000&offset=${from}`);
    const rows = (await res.json()) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

/** Only the columns the super admin's list needs (to count states, search and page). */
export type ClinicLite = Pick<ClinicRow, "id" | "name" | "district" | "state" | "owner_mobile" | "slug" | "status" | "plan" | "valid_from" | "valid_till" | "billing_type" | "deleted_at" | "max_doctors" | "max_nurses" | "logo_version" | "created_at">;
export async function listClinicsLite(): Promise<ClinicLite[]> {
  return pagedAll<ClinicLite>("clinics?select=id,name,district,state,owner_mobile,slug,status,plan,valid_from,valid_till,billing_type,deleted_at,max_doctors,max_nurses,logo_version,created_at&order=created_at.desc,id.desc");
}

export interface PageCounts {
  clinic_id: number;
  tokens_today: number;
  sms_month: number;
  doctors: number;
  inactive_doctors: number;
  nurses: number;
  inactive_nurses: number;
}
/** Counts for one page of clinics, worked out inside the database. */
export async function adminPageCounts(ids: number[], day: string, sinceIso: string): Promise<PageCounts[]> {
  if (!ids.length) return [];
  return rpc<PageCounts[]>("admin_page_counts", { p_ids: ids, p_day: day, p_since: sinceIso });
}

export async function insertClinic(row: Record<string, unknown>): Promise<ClinicRow> {
  const res = await rest(`clinics?select=${await clinicCols()}`, { method: "POST", headers: REPR, body: JSON.stringify(row) });
  return (await clinicRows(res))[0];
}

export async function updateClinic(id: number, patch: Record<string, unknown>): Promise<ClinicRow | null> {
  if (!(await hasPincode()) && ("pincode" in patch || "address" in patch)) {
    const now = await getClinic(id, true);
    const { pincode, ...rest_ } = patch;
    const address = "address" in patch ? patch.address : now?.address;
    patch = { ...rest_, address: joinPincode((address ?? null) as string | null, (("pincode" in patch ? pincode : now?.pincode) ?? null) as string | null) };
  }
  const res = await rest(`clinics?id=eq.${id}&select=${await clinicCols()}`, { method: "PATCH", headers: REPR, body: JSON.stringify(patch) });
  return (await clinicRows(res))[0] ?? null;
}

export interface StaffRow {
  gender?: Gender | null;
  clinic_id: number;
  mobile: string;
  name: string | null;
  role: "owner" | "nurse" | "doctor";
  doctor_id: number | null;
  /** nurses: the doctors this nurse handles, null = all doctors */
  doctor_ids: number[] | null;
  active: boolean;
  /** doctors and nurses: false = switched off the "new booking" push */
  notify?: boolean;
}

const STAFF_COLS = "clinic_id,mobile,name,role,doctor_id,doctor_ids,active";

export async function staffOfMobile(mobile: string): Promise<StaffRow[]> {
  const res = await rest(`clinic_staff?mobile=eq.${q(mobile)}&select=${await staffCols()}`);
  return (await res.json()) as StaffRow[];
}

/** false = the database does not have the column yet (see the end of supabase/schema.sql). */
export async function setStaffNotify(clinicId: number, mobile: string, on: boolean): Promise<boolean> {
  if (!(await hasColumn("clinic_staff", "notify"))) return false;
  await rest(`clinic_staff?clinic_id=eq.${clinicId}&mobile=eq.${q(mobile)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ notify: on }) });
  return true;
}

export async function staffOfClinic(clinicId: number): Promise<StaffRow[]> {
  const res = await rest(`clinic_staff?clinic_id=eq.${clinicId}&select=${await staffCols()}&order=created_at.asc`);
  return (await res.json()) as StaffRow[];
}

export async function clinicsByIds(ids: number[]): Promise<ClinicRow[]> {
  if (!ids.length) return [];
  const res = await rest(`clinics?id=in.(${ids.join(",")})&deleted_at=is.null&select=${await clinicCols()}&order=name.asc`);
  return clinicRows(res);
}

export async function addStaff(clinicId: number, mobile: string, name: string | null, role: "owner" | "nurse" | "doctor", doctorId: number | null = null, doctorIds: number[] | null = null): Promise<void> {
  await rest("clinic_staff?on_conflict=clinic_id,mobile", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ clinic_id: clinicId, mobile, name, role, doctor_id: doctorId, doctor_ids: role === "nurse" ? doctorIds : null }),
  });
}

export async function setStaffName(clinicId: number, mobile: string, name: string | null): Promise<void> {
  await rest(`clinic_staff?clinic_id=eq.${clinicId}&mobile=eq.${q(mobile)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ name }) });
}

/** Sets which doctors a nurse handles (null = all doctors). */
export async function setNurseDoctors(clinicId: number, mobile: string, doctorIds: number[] | null): Promise<void> {
  await rest(`clinic_staff?clinic_id=eq.${clinicId}&mobile=eq.${q(mobile)}&role=eq.nurse`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ doctor_ids: doctorIds }),
  });
}

/** Gives a doctor their own login number (or removes it when mobile is null). A number that is already an owner or nurse is left alone. */
export async function setDoctorLogin(clinicId: number, doctorId: number, name: string, mobile: string | null): Promise<"ok" | "TAKEN"> {
  await rest(`clinic_staff?clinic_id=eq.${clinicId}&doctor_id=eq.${doctorId}&role=eq.doctor`, { method: "DELETE" });
  if (!mobile) return "ok";
  const existing = (await staffOfClinic(clinicId)).find((x) => x.mobile === mobile);
  if (existing) return "TAKEN";
  await addStaff(clinicId, mobile, name, "doctor", doctorId);
  await upsertUser(mobile);
  return "ok";
}

export async function hoursOfDoctors(ids: number[]): Promise<HourRow[]> {
  if (!ids.length) return [];
  const res = await rest(`doctor_hours?doctor_id=in.(${ids.join(",")})&select=doctor_id,weekday,start_time,end_time&limit=5000`);
  return (await res.json()) as HourRow[];
}

export async function getLogo(clinicId: number): Promise<string | null> {
  const res = await rest(`clinic_logos?clinic_id=eq.${clinicId}&select=logo&limit=1`);
  return ((await res.json()) as { logo: string }[])[0]?.logo ?? null;
}

/** Stores the logo (a validated data URL) or removes it (null). The version number changes so phones reload it. */
export async function setLogo(clinicId: number, dataUrl: string | null): Promise<void> {
  if (dataUrl) await rest("clinic_logos?on_conflict=clinic_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ clinic_id: clinicId, logo: dataUrl }) });
  else await rest(`clinic_logos?clinic_id=eq.${clinicId}`, { method: "DELETE" });
  await rest(`clinics?id=eq.${clinicId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ logo_version: dataUrl ? Math.floor(Date.now() / 1000) : 0 }) });
}

export async function removeStaff(clinicId: number, mobile: string): Promise<void> {
  await rest(`clinic_staff?clinic_id=eq.${clinicId}&mobile=eq.${q(mobile)}&role=eq.nurse`, { method: "DELETE" });
}

/** Plan limits: marks the doctors / nurses added last as inactive when over the limit (and active again when under). */
export async function enforceLimits(clinicId: number): Promise<{ inactiveDoctors: number; inactiveNurses: number }> {
  const r = await rpc<{ ok: boolean; inactiveDoctors: number; inactiveNurses: number }>("enforce_limits", { p_clinic: clinicId });
  return { inactiveDoctors: r.inactiveDoctors ?? 0, inactiveNurses: r.inactiveNurses ?? 0 };
}

// ---------- doctors and their calendar ----------
/**
 * "Closed" is only for the day "Finish for today" was pressed, and that day carries a leave entry.
 * A doctor still closed on a day without one is opened again, so nobody has to remember to do it.
 */
async function openedForToday(d: DoctorRow): Promise<DoctorRow> {
  if (d.queue_state === "open") return d;
  const today = todayIST();
  if ((await daysOfDoctor(d.id, today, today)).some((x) => x.kind === "leave")) return d;
  await updateDoctor(d.id, { queue_state: "open" });
  return { ...d, queue_state: "open" };
}

export async function doctorsOfClinic(clinicId: number): Promise<DoctorRow[]> {
  const res = await rest(`doctors?clinic_id=eq.${clinicId}&deleted_at=is.null&order=created_at.asc,id.asc`);
  return Promise.all(((await res.json()) as DoctorRow[]).map(openedForToday));
}

/** Doctors the owner removed, newest first. Their tokens and history are kept (and billed). */
export async function removedDoctorsOfClinic(clinicId: number): Promise<DoctorRow[]> {
  const res = await rest(`doctors?clinic_id=eq.${clinicId}&deleted_at=not.is.null&order=deleted_at.desc&limit=100`);
  return (await res.json()) as DoctorRow[];
}

export async function getDoctor(clinicId: number, id: number): Promise<DoctorRow | null> {
  const res = await rest(`doctors?id=eq.${id}&clinic_id=eq.${clinicId}&deleted_at=is.null&limit=1`);
  const d = ((await res.json()) as DoctorRow[])[0];
  return d ? openedForToday(d) : null;
}

export async function insertDoctor(row: Record<string, unknown>): Promise<DoctorRow> {
  const res = await rest("doctors", { method: "POST", headers: REPR, body: JSON.stringify(await doctorRow(row)) });
  return ((await res.json()) as DoctorRow[])[0];
}

export async function updateDoctor(id: number, patch: Record<string, unknown>): Promise<DoctorRow | null> {
  const res = await rest(`doctors?id=eq.${id}`, { method: "PATCH", headers: REPR, body: JSON.stringify(await doctorRow(patch)) });
  return ((await res.json()) as DoctorRow[])[0] ?? null;
}

export async function hoursOfDoctor(doctorId: number): Promise<HourRow[]> {
  const res = await rest(`doctor_hours?doctor_id=eq.${doctorId}&select=id,doctor_id,weekday,start_time,end_time&order=weekday.asc,start_time.asc`);
  return (await res.json()) as HourRow[];
}

/** Replaces the whole weekly timetable of a doctor. */
export async function setHours(doctorId: number, rows: { weekday: number; start_time: string; end_time: string }[]): Promise<void> {
  await rest(`doctor_hours?doctor_id=eq.${doctorId}`, { method: "DELETE" });
  if (rows.length) await rest("doctor_hours", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(rows.map((r) => ({ ...r, doctor_id: doctorId }))) });
}

export async function daysOfDoctor(doctorId: number, from: string, to: string): Promise<DayRow[]> {
  const res = await rest(`doctor_days?doctor_id=eq.${doctorId}&day=gte.${from}&day=lte.${to}&select=id,doctor_id,day,kind,start_time,end_time,note&order=day.asc,start_time.asc`);
  return (await res.json()) as DayRow[];
}

/** Replaces everything set for one date: [] resets the date to the weekly timetable. */
export async function setDay(doctorId: number, day: string, rows: Omit<DayRow, "id" | "doctor_id" | "day">[]): Promise<void> {
  await rest(`doctor_days?doctor_id=eq.${doctorId}&day=eq.${day}`, { method: "DELETE" });
  if (rows.length) await rest("doctor_days", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(rows.map((r) => ({ ...r, doctor_id: doctorId, day }))) });
}

// ---------- tokens ----------
const TOKEN_COLS =
  "id,clinic_id,doctor_id,day,number,slot_at,code,name,mobile,status,source,postponed,queue_ts,created_at,called_at,finished_at,issued_sent_at,n5_sent_at,n3_sent_at,n1_sent_at,called_sent_at";

export async function tokensOfDoctorDay(doctorId: number, day: string): Promise<TokenRow[]> {
  const res = await rest(`tokens?doctor_id=eq.${doctorId}&day=eq.${day}&select=${await tokenCols()}&order=number.asc&limit=1000`);
  return (await res.json()) as TokenRow[];
}

/** Today's line of a whole clinic (all doctors), only what the public clinic page counts. No patient details. */
export async function tokensOfClinicDay(clinicId: number, day: string): Promise<(QTok & { doctor_id: number })[]> {
  // paged, because the database gives at most 1000 rows at a time
  return pagedAll<QTok & { doctor_id: number }>(`tokens?clinic_id=eq.${clinicId}&day=eq.${day}&select=id,doctor_id,number,status,queue_ts,called_at,finished_at,slot_at,source${await waitCol()}&order=id.asc`);
}

/** Tokens of a clinic over a range of days (for the owner's stats). Only the columns the stats need. */
export async function statRows(clinicId: number, from: string, to: string): Promise<import("./stats.ts").StatRow[]> {
  // The database returns at most 1000 rows at a time, so a long period is read in pages.
  type Raw = Omit<import("./stats.ts").StatRow, "consult_min"> & { consult_min: number | string };
  const out: Raw[] = [];
  for (let from_ = 0; from_ < 100000; from_ += 1000) {
    const page = await rpc<Raw[]>(`stats_rows?order=day,doctor_id,status,source&limit=1000&offset=${from_}`, { p_clinic: clinicId, p_from: from, p_to: to });
    out.push(...page);
    if (page.length < 1000) break;
  }
  return out.map((x) => ({ ...x, consult_min: Number(x.consult_min) }));
}

export async function tokenByCode(code: string): Promise<TokenRow | null> {
  const res = await rest(`tokens?code=eq.${q(code)}&select=${await tokenCols()}&limit=1`);
  return ((await res.json()) as TokenRow[])[0] ?? null;
}

export interface MyToken extends TokenRow {
  clinics: { name: string; slug: string; phone: string | null } | null;
  doctors: { name: string; speciality: string | null } | null;
}

/** A patient's own appointments, newest day first. Guest bookings are left out: nobody checked that number. */
const mySel = async () => `${await tokenCols()},clinics(name,slug,phone),doctors(name,speciality)`;
const ofClinic = (id?: number) => (id ? `&clinic_id=eq.${id}` : "");
/** Appointments that are still ahead of the patient (today or later and not finished). A person never has many of these. */
export async function upcomingOfMobile(mobile: string, today: string, clinicId?: number): Promise<MyToken[]> {
  const res = await rest(`tokens?mobile=eq.${q(mobile)}&day=gte.${today}&status=in.(waiting,serving,skipped)&select=${await mySel()}&order=day.asc,queue_ts.asc&limit=50${ofClinic(clinicId)}`);
  return (await res.json()) as MyToken[];
}
/** One page of the patient's history, newest first. Asks for one extra row to know whether there is more. */
export async function historyOfMobile(mobile: string, today: string, offset: number, size: number, clinicId?: number): Promise<{ rows: MyToken[]; more: boolean }> {
  const res = await rest(
    `tokens?mobile=eq.${q(mobile)}&or=(day.lt.${today},status.in.(done,cancelled))&select=${await mySel()}&order=day.desc,queue_ts.desc&limit=${size + 1}&offset=${offset}${ofClinic(clinicId)}`,
  );
  const rows = (await res.json()) as MyToken[];
  return { rows: rows.slice(0, size), more: rows.length > size };
}

/** Booked slot times of a doctor in a day range (cancelled ones free the slot). */
export async function bookedSlots(doctorId: number, from: string, to: string): Promise<{ day: string; slot_at: string }[]> {
  const res = await rest(`tokens?doctor_id=eq.${doctorId}&day=gte.${from}&day=lte.${to}&slot_at=not.is.null&status=neq.cancelled&select=day,slot_at&limit=5000`);
  return (await res.json()) as { day: string; slot_at: string }[];
}

type SentColumn = "issued_sent_at" | "n5_sent_at" | "n3_sent_at" | "n1_sent_at" | "called_sent_at";

/**
 * Marks alerts as sent. Returns true only for the one caller that got there first (the `main` column was still empty),
 * so a patient is never alerted twice. `also` columns are filled too (bigger levels that are now pointless).
 */
/** Moves a token's place in the line. */
export async function setQueueTs(tokenId: number, queue_ts: string): Promise<void> {
  await rest(`tokens?id=eq.${tokenId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ queue_ts }) });
}

/** Notes that the system chose this token's time, not the patient. */
export async function setAutoTime(tokenId: number): Promise<void> {
  if (!(await hasColumn("tokens", "auto_time"))) return;
  await rest(`tokens?id=eq.${tokenId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ auto_time: true }) });
}

/** Marks a token as reminded. false when it already was. Without the column the notification list is used instead. */
export async function claimReminder(tokenId: number): Promise<boolean> {
  if (!(await hasColumn("tokens", "reminder_sent_at"))) return !(await notifiedTokens("reminder", [tokenId])).has(tokenId);
  const res = await rest(`tokens?id=eq.${tokenId}&reminder_sent_at=is.null`, { method: "PATCH", headers: REPR, body: JSON.stringify({ reminder_sent_at: new Date().toISOString() }) });
  return ((await res.json()) as unknown[]).length > 0;
}

/** Puts a token on the desk's waiting list. */
export async function setWaitlist(tokenId: number): Promise<void> {
  if (!(await hasColumn("tokens", "waitlist"))) return;
  await rest(`tokens?id=eq.${tokenId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ waitlist: true }) });
}

/**
 * Ends what was left open on earlier days: whoever was still waiting or had not come is cancelled, and whoever was
 * inside counts as seen. Written straight to the table, so nobody gets a message or a notification about an old day.
 */
export async function closeOldDays(clinicId: number, today: string): Promise<void> {
  const old = `tokens?clinic_id=eq.${clinicId}&day=lt.${today}`;
  const now = new Date().toISOString();
  const patch = (status: string, set: string) =>
    rest(`${old}&status=${status}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: set, finished_at: now }) });
  await patch("in.(waiting,skipped)", "cancelled");
  await patch("eq.serving", "done");
}

export async function setStaffGender(clinicId: number, mobile: string, gender: string): Promise<void> {
  if (!(await hasColumn("clinic_staff", "gender"))) return;
  await rest(`clinic_staff?clinic_id=eq.${clinicId}&mobile=eq.${q(mobile)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ gender }) });
}

/** Marks a token as cancelled by the clinic. `reason` may be empty. */
export async function setCancelReason(tokenId: number, reason: string): Promise<void> {
  if (!(await hasColumn("tokens", "cancel_reason"))) return;
  await rest(`tokens?id=eq.${tokenId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ cancel_reason: reason }) });
}

export async function setTokenNumber(tokenId: number, number: number): Promise<void> {
  await rest(`tokens?id=eq.${tokenId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ number }) });
}

export async function setTokenMobile(tokenId: number, mobile: string): Promise<void> {
  await rest(`tokens?id=eq.${tokenId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ mobile }) });
}

export async function claimAlert(tokenId: number, main: SentColumn, also: SentColumn[] = []): Promise<boolean> {
  const now = new Date().toISOString();
  const body: Record<string, string> = { [main]: now };
  for (const c of also) body[c] = now;
  const res = await rest(`tokens?id=eq.${tokenId}&${main}=is.null`, { method: "PATCH", headers: REPR, body: JSON.stringify(body) });
  return ((await res.json()) as unknown[]).length > 0;
}

export async function logSms(clinicId: number | null, mobile: string, kind: string, ok: boolean): Promise<void> {
  try {
    await rest("sms_log", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ clinic_id: clinicId, mobile, kind, ok }) });
  } catch (e) {
    console.error("logSms failed", e);
  }
}

// ---------- notifications and push ----------
export interface NotificationRow {
  id: number;
  token_id: number | null;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  created_at: string;
  read_at: string | null;
}

/** Waiting tokens whose booked time is within the next `hours`. */
export async function tokensSlotSoon(nowMs: number, hours: number): Promise<TokenRow[]> {
  const from = new Date(nowMs).toISOString();
  const to = new Date(nowMs + hours * 3_600_000).toISOString();
  const res = await rest(`tokens?status=eq.waiting&mobile=not.is.null&slot_at=gt.${from}&slot_at=lte.${to}&select=${await tokenCols()}&order=slot_at.asc&limit=1000`);
  return (await res.json()) as TokenRow[];
}

/** Which of these tokens already have a notification of this kind. */
export async function notifiedTokens(kind: string, tokenIds: number[]): Promise<Set<number>> {
  if (!tokenIds.length) return new Set();
  const res = await rest(`notifications?kind=eq.${q(kind)}&token_id=in.(${tokenIds.join(",")})&select=token_id`);
  return new Set(((await res.json()) as { token_id: number }[]).map((r) => r.token_id));
}

export async function addNotification(n: { mobile: string; token_id: number | null; kind: string; title: string; body: string; url: string }): Promise<void> {
  await rest("notifications", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(n) });
}

export async function notificationsOf(mobile: string, clinicId?: number): Promise<NotificationRow[]> {
  // a notification belongs to the clinic of its token
  const only = clinicId ? `,tokens!inner(clinic_id)&tokens.clinic_id=eq.${clinicId}` : "";
  const res = await rest(`notifications?mobile=eq.${q(mobile)}&select=id,token_id,kind,title,body,url,created_at,read_at${only}&order=created_at.desc&limit=50`);
  return (await res.json()) as NotificationRow[];
}

export async function markNotificationsRead(mobile: string, ids?: number[]): Promise<void> {
  if (ids && !ids.length) return;
  await rest(`notifications?mobile=eq.${q(mobile)}&read_at=is.null${ids ? `&id=in.(${ids.join(",")})` : ""}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ read_at: new Date().toISOString() }) });
}

export interface SubRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export async function subsOfMobile(mobile: string): Promise<SubRow[]> {
  const res = await rest(`push_subs?mobile=eq.${q(mobile)}&select=endpoint,p256dh,auth`);
  return (await res.json()) as SubRow[];
}

export async function saveSub(mobile: string, s: SubRow): Promise<void> {
  await rest("push_subs?on_conflict=endpoint", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ endpoint: s.endpoint, mobile, p256dh: s.p256dh, auth: s.auth }),
  });
}

export async function deleteSub(endpoint: string): Promise<void> {
  await rest(`push_subs?endpoint=eq.${q(endpoint)}`, { method: "DELETE" });
}

export async function setUserName(mobile: string, name: string): Promise<void> {
  await rest(`users?mobile=eq.${q(mobile)}&name=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ name }) });
}

/** How many patients are still booked (not finished or cancelled) for a doctor from this day on. */
export async function openTokenCount(doctorId: number, fromDay: string): Promise<number> {
  const res = await rest(`tokens?doctor_id=eq.${doctorId}&day=gte.${fromDay}&status=in.(waiting,serving,skipped)&select=id&limit=1000`);
  return ((await res.json()) as unknown[]).length;
}

/** Open (waiting / serving / skipped) tokens of a doctor on one day. */
export async function openTokensOn(doctorId: number, day: string): Promise<TokenRow[]> {
  const res = await rest(`tokens?doctor_id=eq.${doctorId}&day=eq.${day}&status=in.(waiting,serving,skipped)&select=${await tokenCols()}&order=queue_ts.asc&limit=1000`);
  return (await res.json()) as TokenRow[];
}

export async function doctorById(id: number): Promise<DoctorRow | null> {
  const res = await rest(`doctors?id=eq.${id}&deleted_at=is.null&limit=1`);
  const d = ((await res.json()) as DoctorRow[])[0];
  return d ? openedForToday(d) : null;
}

// ---------- leave requests ----------
const LEAVE_COLS = "id,clinic_id,mobile,role,doctor_id,name,days,reason,status,decided_by,decided_at,decision_note,cancelled_tokens,created_at";

export async function insertLeave(row: { clinic_id: number; mobile: string; role: "doctor" | "nurse"; doctor_id: number | null; name: string; days: string[]; reason: string | null }): Promise<LeaveRow> {
  const res = await rest("leave_requests", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
  return ((await res.json()) as LeaveRow[])[0];
}

/** Newest first. `mobile` limits it to one person's requests. */
export async function leavesOfClinic(clinicId: number, mobile?: string): Promise<LeaveRow[]> {
  const who = mobile ? `&mobile=eq.${q(mobile)}` : "";
  const res = await rest(`leave_requests?clinic_id=eq.${clinicId}${who}&select=${LEAVE_COLS}&order=created_at.desc&limit=200`);
  return (await res.json()) as LeaveRow[];
}

export async function getLeave(clinicId: number, id: number): Promise<LeaveRow | null> {
  const res = await rest(`leave_requests?clinic_id=eq.${clinicId}&id=eq.${id}&select=${LEAVE_COLS}&limit=1`);
  return ((await res.json()) as LeaveRow[])[0] ?? null;
}

/**
 * Moves a request out of `from` into a new status. The filter on the old status makes it safe if two people press at once:
 * only the first one changes a row (returns true).
 */
/** Takes dates out of a request (the leave on them was cancelled). */
export async function setLeaveDays(id: number, days: string[]): Promise<void> {
  await rest(`leave_requests?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ days }) });
}

export async function setLeaveStatus(id: number, from: LeaveStatus, patch: { status: LeaveStatus; decided_by: string; decision_note?: string | null; cancelled_tokens?: number }): Promise<boolean> {
  const res = await rest(`leave_requests?id=eq.${id}&status=eq.${from}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, decided_at: new Date().toISOString() }) });
  return ((await res.json()) as unknown[]).length === 1;
}

/**
 * The super admin gives the clinic a new owner number. The old owner loses access at once (access is checked against the staff list
 * on every request). Returns "TAKEN" when the new number is already a nurse or doctor of this clinic.
 */
export async function changeOwner(clinicId: number, oldMobile: string, newMobile: string): Promise<"ok" | "TAKEN"> {
  if (oldMobile === newMobile) return "ok";
  const res = await rest(`clinic_staff?clinic_id=eq.${clinicId}&mobile=eq.${q(newMobile)}&select=role&limit=1`);
  const there = ((await res.json()) as { role: string }[])[0];
  if (there && there.role !== "owner") return "TAKEN";
  await rest(`clinic_staff?clinic_id=eq.${clinicId}&role=eq.owner`, { method: "DELETE" });
  await addStaff(clinicId, newMobile, null, "owner");
  await updateClinic(clinicId, { owner_mobile: newMobile });
  return "ok";
}

// ---------- doctor profile pictures ----------
export async function getDoctorPhoto(doctorId: number): Promise<string | null> {
  const res = await rest(`doctor_photos?doctor_id=eq.${doctorId}&select=photo&limit=1`);
  return ((await res.json()) as { photo: string }[])[0]?.photo ?? null;
}

/** Stores the picture (a validated data URL) or removes it (null). The version changes so phones reload it. */
export async function setDoctorPhoto(doctorId: number, dataUrl: string | null): Promise<void> {
  if (dataUrl) await rest("doctor_photos?on_conflict=doctor_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ doctor_id: doctorId, photo: dataUrl }) });
  else await rest(`doctor_photos?doctor_id=eq.${doctorId}`, { method: "DELETE" });
  await updateDoctor(doctorId, { photo_version: dataUrl ? Math.floor(Date.now() / 1000) : 0 });
}

// ---------- days the whole clinic is closed ----------
export interface ClosedDay {
  day: string;
  reason: string | null;
}

export async function closedDaysOf(clinicId: number, from: string, to: string): Promise<ClosedDay[]> {
  const res = await rest(`clinic_closed_days?clinic_id=eq.${clinicId}&day=gte.${from}&day=lte.${to}&select=day,reason&order=day.asc&limit=400`);
  return (await res.json()) as ClosedDay[];
}

export async function addClosedDays(clinicId: number, days: string[], reason: string | null): Promise<void> {
  await rest("clinic_closed_days?on_conflict=clinic_id,day", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(days.map((day) => ({ clinic_id: clinicId, day, reason }))),
  });
}

export async function removeClosedDay(clinicId: number, day: string): Promise<void> {
  await rest(`clinic_closed_days?clinic_id=eq.${clinicId}&day=eq.${day}`, { method: "DELETE" });
}

/** Open (waiting / serving / skipped) tokens of every doctor of the clinic on one day. */
export async function openTokensOfClinicDay(clinicId: number, day: string): Promise<TokenRow[]> {
  const res = await rest(`tokens?clinic_id=eq.${clinicId}&day=eq.${day}&status=in.(waiting,serving,skipped)&select=${await tokenCols()}&order=queue_ts.asc&limit=2000`);
  return (await res.json()) as TokenRow[];
}

// ---------- billing ----------

export async function listPayments(clinicId: number): Promise<PaymentRow[]> {
  const res = await rest(`clinic_payments?clinic_id=eq.${clinicId}&order=paid_on.desc,id.desc&limit=500&select=*`);
  return (await res.json()) as PaymentRow[];
}

export async function addPayment(row: Omit<PaymentRow, "id" | "created_at">): Promise<PaymentRow> {
  const res = await rest("clinic_payments", { method: "POST", headers: REPR, body: JSON.stringify(row) });
  return ((await res.json()) as PaymentRow[])[0];
}

export async function deletePayment(clinicId: number, id: number): Promise<void> {
  await rest(`clinic_payments?id=eq.${id}&clinic_id=eq.${clinicId}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
}

/** Number of tokens of the clinic per status between two days (the end day is not included). */
export async function tokenCountsRange(clinicId: number, from: string, to: string): Promise<{ status: string; n: number }[]> {
  try {
    return await rpc<{ status: string; n: number }[]>("token_counts", { p_clinic: clinicId, p_from: from, p_to: to });
  } catch (e) {
    // An older schema.sql forgot to let the server run this function (403). Count the rows here instead.
    if (!(e instanceof DbError && e.status === 403)) throw e;
    const rows = await pagedAll<{ status: string }>(`tokens?clinic_id=eq.${clinicId}&day=gte.${from}&day=lt.${to}&select=status&order=id.asc`);
    const n = new Map<string, number>();
    for (const r of rows) n.set(r.status, (n.get(r.status) ?? 0) + 1);
    return [...n].map(([status, count]) => ({ status, n: count }));
  }
}

// Demo requests from the home page. They live in the notifications table (so no new table is needed) under a `mobile`
// that is not a phone number, so no login can ever read them. `body` is the caller's number, `read_at` = contacted.
const DEMO_BOX = "demo-request";

export interface DemoRequest { id: number; mobile: string; created_at: string }

export async function openDemoRequests(): Promise<DemoRequest[]> {
  const res = await rest(`notifications?mobile=eq.${DEMO_BOX}&read_at=is.null&select=id,body,created_at&order=created_at.desc&limit=200`);
  return ((await res.json()) as { id: number; body: string; created_at: string }[]).map((r) => ({ id: r.id, mobile: r.body, created_at: r.created_at }));
}

/** A number that is already waiting for our call is not listed twice. */
export async function addDemoRequest(mobile: string): Promise<void> {
  if ((await openDemoRequests()).some((r) => r.mobile === mobile)) return;
  await addNotification({ mobile: DEMO_BOX, token_id: null, kind: "demo_request", title: "Demo request", body: mobile, url: "/admin" });
}

export async function closeDemoRequest(id: number): Promise<void> {
  await rest(`notifications?id=eq.${id}&mobile=eq.${DEMO_BOX}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ read_at: new Date().toISOString() }) });
}

/** The name the person saves on their profile page: replaces what was there. */
export async function saveUserName(mobile: string, name: string) {
  await rest(`users?mobile=eq.${q(mobile)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ name }) });
}

// App-wide settings live in the users table under a name that no mobile number can be, so no new table is needed.
export async function readSetting(key: string): Promise<string | null> {
  const res = await rest(`users?mobile=eq.setting:${key}&select=name&limit=1`);
  return ((await res.json()) as { name: string | null }[])[0]?.name ?? null;
}

/** Every setting whose key matches, e.g. "seen-*". */
export async function readSettingsLike(pattern: string): Promise<{ key: string; value: string }[]> {
  const res = await rest(`users?mobile=like.setting:${pattern}&select=mobile,name&limit=1000`);
  return ((await res.json()) as { mobile: string; name: string | null }[]).map((r) => ({ key: r.mobile.slice("setting:".length), value: r.name ?? "" }));
}

export async function writeSetting(key: string, value: string): Promise<void> {
  await rest("users?on_conflict=mobile", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ mobile: `setting:${key}`, name: value }) });
}
