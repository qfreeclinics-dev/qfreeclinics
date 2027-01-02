// Turns database rows into the small objects the screens need. Pure functions, so they can be tested.
import { aheadOf, avgServiceMinutes, delayMinutes, doctorActive, estimateWaitMinutes, hasActualAverage, isExtra, servingToken, summarize, waitingOrder, type QTok } from "./queue.ts";
import { isLive } from "./plan.ts";
import { shownNumber } from "./numbering.ts";
import { breakActive, breakMinutesLeft } from "./brk.ts";
import { farFromSlot } from "./reminder.ts";
import { bookingWindow } from "./leave.ts";
import { formatHours, istParts } from "./slots.ts";
import type { ClinicRow, ClinicView, DoctorRow, DoctorView, HourRow, StaffTokenView, StaffView, TokenRow, TokenView } from "./types.ts";

export function isAccepting(c: ClinicRow, day: string): boolean {
  return isLive(c, day);
}

/** The doctor's short break for screens, or null when none is running or planned. */
export function shortBreakView(d: DoctorRow, nowMs: number): DoctorView["shortBreak"] {
  const minutes = breakMinutesLeft(d, nowMs);
  if (!minutes || !d.break_from || !d.break_until) return null;
  return { from: istParts(d.break_from).time, until: istParts(d.break_until).time, minutes, active: breakActive(d, nowMs), reason: d.break_reason };
}

export function buildDoctorView(c: ClinicRow, d: DoctorRow, tokens: QTok[], day: string, hours: HourRow[] = [], nowMs: number = Date.now()): DoctorView {
  const s = summarize(tokens);
  const brk = day === istParts(new Date(nowMs).toISOString()).day ? shortBreakView(d, nowMs) : null;
  const avg = avgServiceMinutes(tokens, d.consult_minutes);
  return {
    id: d.id,
    name: d.name,
    speciality: d.speciality,
    gender: d.gender ?? null,
    qualification: d.qualification,
    experienceYears: d.experience_years,
    fee: d.fee,
    languages: d.languages,
    about: d.about,
    hours: formatHours(hours),
    consultMinutes: d.consult_minutes,
    advanceDays: bookingWindow(c.advance_days),
    state: d.queue_state,
    accepting: isAccepting(c, day) && d.active,
    full: s.issued >= d.max_per_day,
    photoVersion: d.photo_version ?? 0,
    serving: s.serving,
    servingExtra: tokens.some((t) => t.status === "serving" && isExtra(t, tokens)),
    waiting: s.waiting,
    next: waitingOrder(tokens).slice(0, 5).map((t) => t.number),
    estWaitNew: estimateWaitMinutes(s.waiting, avg, s.serving !== null, brk?.minutes ?? 0),
    shortBreak: brk,
  };
}

/** `todays` are today's tokens grouped by doctor id. Only active doctors are shown to patients. */
export function buildClinicView(c: ClinicRow, doctors: DoctorRow[], todays: Record<number, QTok[]>, day: string, hours: HourRow[] = [], closed: ClinicView["closed"] = []): ClinicView {
  return {
    slug: c.slug,
    name: c.name,
    address: c.address,
    district: c.district,
    state: c.state,
    pincode: c.pincode ?? null,
    phone: c.phone,
    phone2: c.phone2,
    landline: c.landline,
    landline2: c.landline2,
    hours: c.hours_text,
    logoVersion: c.logo_version,
    patientLogin: c.patient_login,
    accepting: isAccepting(c, day),
    closed,
    doctors: doctors.filter((d) => d.active).map((d) => buildDoctorView(c, d, todays[d.id] ?? [], day, hours.filter((h) => h.doctor_id === d.id))),
  };
}

/** `todays` are today's tokens of the token's doctor. */
export function buildTokenView(c: ClinicRow, d: DoctorRow, todays: QTok[], token: TokenRow, day: string, viewerMobile: string | null = null, nowMs: number = Date.now()): TokenView {
  const isToday = token.day === day;
  const live = isToday ? todays : [];
  const ahead = isToday ? aheadOf(live, token.id) : null;
  const avg = avgServiceMinutes(live, d.consult_minutes);
  const serving = servingToken(live);
  const brk = isToday ? shortBreakView(d, nowMs) : null;
  // a token without a booked time may have joined before the doctor starts: its wait begins at that start
  const startsIn = token.slot_at ? 0 : Math.max(0, Math.ceil((new Date(live.find((t) => t.id === token.id)?.queue_ts ?? 0).getTime() - nowMs) / 60000));
  const lineWait = ahead === null ? null : startsIn + estimateWaitMinutes(ahead, avg, serving !== null, brk?.minutes ?? 0);
  // With a booked slot the patient is expected at that time. Only a doctor who is behind, or one who has started and is ahead, moves it.
  let wait = lineWait;
  let earlyMin = 0;
  if (lineWait !== null && token.slot_at) {
    const toSlot = Math.ceil((new Date(token.slot_at).getTime() - nowMs) / 60000);
    const diff = lineWait - toSlot;
    const started = doctorActive(live, nowMs);
    if (farFromSlot(token.slot_at, nowMs)) wait = Math.max(lineWait, toSlot);
    else if (diff < 5) {
      if (started && diff <= -5) earlyMin = -diff;
      else wait = Math.max(0, toSlot);
    }
  }
  return {
    clinic: { slug: c.slug, name: c.name, phone: c.phone, logoVersion: c.logo_version },
    doctor: { id: d.id, name: d.name, speciality: d.speciality },
    number: shownNumber(token.number),
    cancelReason: token.cancel_reason ?? null,
    name: token.name,
    day: token.day,
    slotTime: token.slot_at ? istParts(token.slot_at).time : null,
    autoTime: token.auto_time === true,
    waitlist: token.waitlist === true,
    status: isToday ? live.find((t) => t.id === token.id)?.status ?? token.status : token.status,
    isToday,
    ahead,
    estWait: wait,
    etaTime: wait === null ? null : istParts(new Date(nowMs + wait * 60000).toISOString()).time,
    delayMin: lineWait === null ? 0 : delayMinutes(token.slot_at, nowMs, lineWait),
    earlyMin,
    avgActual: hasActualAverage(live),
    notStarted: isToday && !live.some((t) => t.status === "serving" || t.status === "done"),
    serving: serving ? serving.number : null,
    servingExtra: serving !== null && isExtra(serving, live),
    guest: token.source === "guest",
    canManage: viewerMobile !== null && token.mobile === viewerMobile,
    avgMinutes: avg,
    behind: ahead === null ? 0 : Math.max(0, waitingOrder(live).length - ahead - 1),
    postponesLeft: Math.max(0, 2 - (token.postponed ?? 0)),
    shortBreak: brk,
  };
}

const minutesSince = (iso: string | null, nowMs: number) => (iso ? Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000)) : 0);

export function buildStaffView(
  c: ClinicRow,
  doctors: DoctorRow[],
  d: DoctorRow | null,
  tokens: TokenRow[],
  role: StaffView["role"],
  link: string,
  day: string,
  nowMs: number = Date.now(),
): StaffView {
  const row = (t: TokenRow): StaffTokenView => ({
    id: t.id,
    number: t.number,
    name: t.name,
    mobile: t.mobile,
    source: t.source,
    extra: isExtra(t, tokens),
    slotTime: t.slot_at ? istParts(t.slot_at).time : null,
    status: t.status,
    waitingMinutes: minutesSince(t.queue_ts, nowMs),
    servingMinutes: t.status === "serving" ? minutesSince(t.called_at, nowMs) : null,
  });
  const s = summarize(tokens);
  const serving = servingToken(tokens);
  return {
    clinic: { ...c, link },
    role,
    doctors: doctors.map((x) => ({ id: x.id, name: x.name, active: x.active, state: x.queue_state })),
    doctor: d,
    serving: serving ? row(serving) : null,
    waiting: waitingOrder(tokens).map(row),
    skipped: tokens.filter((t) => t.status === "skipped").sort((a, b) => a.number - b.number).map(row),
    finished: tokens.filter((t) => t.status === "done").sort((a, b) => (b.finished_at ?? "").localeCompare(a.finished_at ?? "")).map(row),
    // a cancelled token may have given its number to another one: it shows the number it had
    dropped: tokens.filter((t) => t.status === "cancelled").reverse().map((t) => ({ ...row(t), number: shownNumber(t.number) })),
    done: s.done,
    cancelled: s.cancelled,
    issued: s.issued,
    avgMinutes: avgServiceMinutes(tokens, d?.consult_minutes ?? 10),
    accepting: isAccepting(c, day) && (d?.active ?? true),
  };
}
