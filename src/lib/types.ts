// Shapes shared by the server and the screens.
import type { TokenStatus } from "./queue.ts";

export type QueueState = "open" | "break" | "closed";
export type ClinicStatus = "pending" | "active" | "suspended";
export type TokenSource = "online" | "guest" | "nurse" | "walkin";

export interface ClinicRow {
  id: number;
  slug: string;
  name: string;
  address: string | null;
  district: string | null;
  state: string | null;
  pincode?: string | null;
  phone: string | null;
  phone2: string | null;
  landline: string | null;
  landline2: string | null;
  hours_text: string | null;
  owner_mobile: string;
  status: ClinicStatus;
  max_doctors: number;
  max_nurses: number;
  /** false = the clinic page offers guest booking only. */
  patient_login: boolean;
  /** How many days ahead patients may pre-book (0..60). The owner sets it. */
  advance_days: number;
  valid_till: string | null;
  /** The plan starts on this day (null = already started). */
  valid_from: string | null;
  billing_type: "standard" | "per_token" | null;
  billing_rate: number | null;
  plan: "demo" | "paid";
  /** Set when the super admin deleted the clinic (it can be restored). */
  deleted_at: string | null;
  /** 0 = no logo. The image itself is served by /api/public/clinic/<code>/logo. */
  logo_version: number;
  created_at: string;
}

export interface DoctorRow {
  gender?: Gender | null;
  id: number;
  clinic_id: number;
  name: string;
  speciality: string | null;
  qualification: string | null;
  experience_years: number | null;
  fee: number | null;
  languages: string | null;
  about: string | null;
  mobile: string | null;
  consult_minutes: number;
  max_per_day: number;
  advance_days: number;
  queue_state: QueueState;
  /** 0 = no profile picture. */
  photo_version: number;
  /** A short break set by the doctor or front desk (from, until as ISO times). null = none. */
  break_from: string | null;
  break_until: string | null;
  break_reason: string | null;
  active: boolean;
  deleted_at: string | null;
  created_at: string;
}

export interface HourRow {
  id?: number;
  doctor_id?: number;
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface DayRow {
  id?: number;
  doctor_id?: number;
  day: string;
  kind: "leave" | "custom";
  start_time: string | null;
  end_time: string | null;
  note?: string | null;
}

export interface TokenRow {
  /** Set when the clinic cancelled it ("" = no reason given). */
  cancel_reason?: string | null;
  id: number;
  clinic_id: number;
  doctor_id: number;
  day: string;
  number: number;
  slot_at: string | null;
  code: string;
  name: string;
  mobile: string | null;
  status: TokenStatus;
  source: TokenSource;
  postponed: number;
  queue_ts: string;
  created_at: string;
  called_at: string | null;
  finished_at: string | null;
  issued_sent_at: string | null;
  n5_sent_at: string | null;
  n3_sent_at: string | null;
  n1_sent_at: string | null;
  called_sent_at: string | null;
  auto_time?: boolean;
  waitlist?: boolean;
}

/** What anybody holding the clinic link may see about one doctor. No names, no mobiles of patients. */
export interface DoctorView {
  id: number;
  name: string;
  speciality: string | null;
  gender: Gender | null;
  qualification: string | null;
  experienceYears: number | null;
  fee: number | null;
  languages: string | null;
  about: string | null;
  /** Weekly timetable as text, e.g. "Mon–Sat 09:00–13:00, 17:00–20:00". Empty when no timetable. */
  hours: string;
  consultMinutes: number;
  advanceDays: number;
  state: QueueState;
  /** false when the doctor is inactive (over the plan limit) or the clinic is not accepting. */
  accepting: boolean;
  full: boolean;
  /** Tokens that can still be booked today; null or absent = no session today. */
  left?: number | null;
  /** the clinic has stopped today's online tokens for a while */
  onlinePaused?: boolean;
  /** the owner has switched online booking off */
  onlineStopped?: boolean;
  /** 0 = no profile picture; the image is /api/public/doctor/<id>/photo?v=<photoVersion>. */
  photoVersion: number;
  /** A short break running or planned today: from/until as HH:MM, minutes still to come, optional reason. null = none. */
  shortBreak: { from: string; until: string; minutes: number; active: boolean; reason: string | null } | null;
  serving: number | null;
  /** the one inside now is an extra patient, sent in between the booked ones */
  servingExtra: boolean;
  waiting: number;
  next: number[];
  estWaitNew: number;
}

export interface ClinicView {
  /** the owner has switched online booking off for the whole clinic */
  onlineStopped?: boolean;
  /** patients choose only the date: booking takes the next free time of it */
  directBooking?: boolean;
  appName?: string;
  specialities?: string[];
  /** seconds between refreshes, set by the super admin */
  refreshSec?: number;
  /** waiting-room TV, set by the super admin for each clinic */
  tv?: { on: boolean; sec: number };
  slug: string;
  name: string;
  address: string | null;
  district: string | null;
  state: string | null;
  pincode?: string | null;
  phone: string | null;
  phone2: string | null;
  landline: string | null;
  landline2: string | null;
  hours: string | null;
  logoVersion: number;
  patientLogin: boolean;
  accepting: boolean;
  /** Days the whole clinic is closed (today and the next 60 days). */
  closed: { day: string; reason: string | null }[];
  doctors: DoctorView[];
}

export interface TokenView {
  /** seconds between refreshes, set by the super admin */
  refreshSec?: number;
  cancelReason: string | null;
  clinic: { slug: string; name: string; phone: string | null; logoVersion: number };
  doctor: { id: number; name: string; speciality: string | null };
  number: number;
  name: string;
  day: string;
  slotTime: string | null;
  /** the patient picked no time: the slot was given by the system */
  autoTime: boolean;
  /** an extra patient on the waiting list: no time, called when the doctor is free */
  waitlist: boolean;
  status: TokenStatus;
  isToday: boolean;
  ahead: number | null;
  estWait: number | null;
  /** About what time the patient will be seen (IST, like "11:40"), from the real average. null when not waiting today. */
  etaTime: string | null;
  /** Minutes before the booked slot the patient may be called, when the doctor is ahead of time. */
  earlyMin: number;
  /** Minutes behind the booked time (0 = on time, or no booked time). */
  delayMin: number;
  /** The average comes from today's real visits, not from the clinic setting. */
  /** nobody has been seen by this doctor today */
  notStarted?: boolean;
  avgActual: boolean;
  serving: number | null;
  servingExtra: boolean;
  /** true for a booking made without login */
  guest: boolean;
  /** the viewer is logged in as the patient: may cancel and move the turn back */
  canManage: boolean;
  /** recent average minutes one patient takes */
  avgMinutes: number;
  /** patients waiting behind this one (the turn can be moved behind at most this many) */
  behind: number;
  postponesLeft: number;
  /** The day the desk asked this patient to come again; reason only for the patient's own login. */
  nextVisit?: { dueOn: string; doctor: string; reason: string | null } | null;
  /** The doctor's short break today (running or planned), already counted in estWait. */
  shortBreak: { from: string; until: string; minutes: number; active: boolean; reason: string | null } | null;
}

export interface StaffTokenView {
  id: number;
  number: number;
  name: string;
  mobile: string | null;
  source: TokenSource;
  extra: boolean;
  slotTime: string | null;
  status: TokenStatus;
  waitingMinutes: number;
  servingMinutes: number | null;
}

export interface StaffView {
  extras?: { appName: string; specialities: string };
  slotsLeft?: number | null;
  /** the doctor shown is on leave today: no token of any kind */
  onLeave?: boolean;
  /** "Next visit" is on for this clinic */
  nextVisit?: boolean;
  /** patients pick their own time here: the desk finishes one, and calls the next only when they have come */
  slotBooking?: boolean;
  /** the owner has switched online booking off for this doctor or the whole clinic */
  onlineStopped?: boolean;
  /** today's tokens stopped for this doctor */
  paused?: { online: boolean; walkin: boolean };
  tvOn?: boolean;
  /** seconds between refreshes, set by the super admin */
  refreshSec?: number;
  clinic: ClinicRow & { link: string };
  role: "owner" | "nurse" | "doctor" | "super";
  doctors: { id: number; name: string; active: boolean; state: QueueState }[];
  doctor: DoctorRow | null;
  serving: StaffTokenView | null;
  waiting: StaffTokenView[];
  skipped: StaffTokenView[];
  /** today's finished and cancelled tokens, the newest first */
  finished: StaffTokenView[];
  dropped: StaffTokenView[];
  done: number;
  cancelled: number;
  issued: number;
  avgMinutes: number;
  accepting: boolean;
}

export interface Slot {
  /** "10:20" in Indian time */
  time: string;
  /** ISO timestamp with +05:30 */
  at: string;
  free: boolean;
}

export const GENDERS = ["female", "male", "other"] as const;
export type Gender = (typeof GENDERS)[number];
