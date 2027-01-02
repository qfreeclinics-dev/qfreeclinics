// Server-side queue actions: call the atomic SQL functions, then send any alerts that became due.
import { to12 } from "./time12.ts";
import { after } from "next/server";
import { setAutoTime, claimReminder,
  addNotification, bookedSlots, claimAlert, closedDaysOf, daysOfDoctor, deleteSub, DbError, hoursOfDoctor, logSms, rpc, subsOfMobile, setQueueTs, setWaitlist, tokensOfDoctorDay, upsertUser, updateDoctor, setTokenMobile, setTokenNumber,
} from "./db.ts";
import { nextWaitNumber, releasedNumber, tokenNo, wantedNumber } from "./numbering.ts";
import { appUrl } from "./http.ts";
import { afterLastSlot, planJoin, slotWindows, type JoinPlan } from "./joinQueue.ts";
import { breakMinutesLeft, type BreakPlan } from "./brk.ts";
import { bookingWindow, STAFF_BOOK_DAYS } from "./leave.ts";
import { aheadOf, avgServiceMinutes, LEVELS, countsToLimit, pickAlerts, servingToken, waitingOrder, type Level } from "./queue.ts";
import { farFromSlot, breakConcerns, reminderDue } from "./reminder.ts";
import { buildTokenView } from "./views.ts";
import { clinicIcon, pushConfigured, sendPush } from "./push.ts";
import { dayKind, isFreeSlot, istParts, slotsFor, windowsFor } from "./slots.ts";
import { extraCount, extraWindows } from "./extra.ts";
import { doctorExtra, doctorOnlineStopped, doctorPaused, nextVisitOn } from "./extrasOps.ts";
import { visitsOfMobile } from "./nextVisitDb.ts";
import { pauseKind } from "./pause.ts";
import { sendSms, smsConfigured } from "./sms.ts";
import { smsText, type AlertKind } from "./texts.ts";
import { addDays, dmy, todayIST } from "./time.ts";
import { clinicState, isLive } from "./plan.ts";
import { newTokenCode } from "./validate.ts";
import type { ClinicRow, DoctorRow, TokenRow } from "./types.ts";

type RpcResult<K extends string> = ({ ok: true } & { [P in K]: TokenRow | null }) | { ok: false; error: string };

function later(fn: () => Promise<void>) {
  const run = () => fn().catch((e) => console.error("background job failed", e));
  try {
    after(run);
  } catch {
    void run();
  }
}

const COL = { 5: "n5_sent_at", 3: "n3_sent_at", 1: "n1_sent_at" } as const;

/** "05 Jan, 10:30" (or just the date for a walk-in token). */
export function whenText(t: Pick<TokenRow, "day" | "slot_at">): string {
  const date = dmy(t.day);
  return t.slot_at ? `${date}, ${to12(istParts(t.slot_at).time)}` : date;
}

/**
 * Tells one patient: in-app notification (always, it is also their history), web push, and SMS.
 * SMS is the fallback: it is sent only when push did not reach the patient (or for a nurse-made booking).
 */
export async function notify(c: ClinicRow, d: DoctorRow, t: TokenRow, kind: AlertKind, ahead?: number, extra: { until?: string; mins?: number; reason?: string; sms?: boolean; eta?: string } = {}): Promise<void> {
  if (!t.mobile) return;
  const url = `${appUrl()}/t/${t.code}`;
  const vars = { clinic: c.name, doctor: d.name, n: t.number, ahead, when: whenText(t), name: t.name, next: kind === "done" ? await nextVisitLine(c.id, t) : "", ...extra };
  const body = smsText(kind, { ...vars, url: "" }).replace(/\s*:?\s*$/, "").replace(/\s{2,}/g, " ").trim();
  // Seen only by someone who logged in with this number (OTP), also for a booking made without login.
  try {
    await addNotification({ mobile: t.mobile, token_id: t.id, kind, title: c.name, body, url: `/t/${t.code}` });
  } catch (e) {
    console.error("notification save failed", e);
  }
  let pushed = false;
  if (pushConfigured()) {
    for (const s of await subsOfMobile(t.mobile)) {
      // "5 before you" and "your turn" shake the phone longer, so it is not missed in a pocket (Android only)
      const r = await sendPush(s, { title: c.name, body, url: `/t/${t.code}`, tag: `t${t.id}`, icon: clinicIcon(c), buzz: kind === "near" || kind === "called" });
      if (r === "ok") pushed = true;
      if (r === "gone") await deleteSub(s.endpoint);
    }
  }
  // SMS costs money, so only two messages use it: the booking, and then the first "patients before you" or the reminder. And only when push did not reach.
  // a picked time has no "before you" alert: its reminder takes that message's place
  const wantSms = !pushed && (kind === "booked" || kind === "reminder" || (kind === "near" && extra.sms === true));
  if (wantSms && smsConfigured()) {
    try {
      await sendSms({ mobile: t.mobile, kind, text: smsText(kind, { ...vars, url }), vars: { clinic: c.name, doctor: d.name, n: String(tokenNo(t.number)), ahead: String(ahead ?? ""), when: vars.when, until: extra.until ?? "", mins: String(extra.mins ?? ""), url } });
      await logSms(c.id, t.mobile, kind, true);
    } catch (e) {
      console.error("SMS failed", kind, e);
      await logSms(c.id, t.mobile, kind, false);
    }
  }
}

/** " Next visit: <date>." for the visit just noted for this patient; empty when there is none. Never stops the message. */
async function nextVisitLine(clinicId: number, t: TokenRow): Promise<string> {
  try {
    if (!t.mobile || !(await nextVisitOn(clinicId))) return "";
    const same = (a: string) => a.trim().toLowerCase() === t.name.trim().toLowerCase();
    const mine = ((await visitsOfMobile(t.mobile, addDays(todayIST(), 1), clinicId)) ?? []).filter((v) => same(v.name));
    const latest = mine.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    return latest ? ` Next visit: ${dmy(latest.due_on)}.` : "";
  } catch (e) {
    console.error("next visit for message failed", e);
    return "";
  }
}

/** " Expected about 5:50 PM." for a message; empty when the token has no estimate. */
function expected(c: ClinicRow, d: DoctorRow, todays: TokenRow[], t: TokenRow, nowMs: number): string {
  const eta = buildTokenView(c, d, todays, t, todayIST(), null, nowMs).etaTime;
  return eta ? ` Expected about ${to12(eta)}.` : "";
}

/** Sends one "your time is coming" reminder, with how late the doctor is. false when it was sent before. */
export async function remind(c: ClinicRow, d: DoctorRow, t: TokenRow, todays: TokenRow[], nowMs: number = Date.now()): Promise<boolean> {
  if (!(await claimReminder(t.id))) return false;
  const late = buildTokenView(c, d, todays, t, todayIST(), null, nowMs).delayMin;
  await notify(c, d, t, "reminder", undefined, late >= 10 ? { mins: late, eta: expected(c, d, todays, t, nowMs) } : {});
  return true;
}

/** Sends the alerts that are due for one doctor: "5 / 3 / 1 before you", "your turn", and the reminder. Each is claimed once. */
export async function runAlerts(c: ClinicRow, d: DoctorRow): Promise<void> {
  const tokens = await tokensOfDoctorDay(d.id, todayIST());
  const { called, near } = pickAlerts(tokens);
  for (const t of called) if (await claimAlert(t.id, "called_sent_at")) await notify(c, d, t, "called");
  // also here, not only on the 10-minute timer
  for (const t of tokens.filter((x) => reminderDue(x, Date.now()))) await remind(c, d, t, tokens);
  for (const { token, ahead, level, claim } of near) {
    const also = claim.filter((l) => l !== level).map((l) => COL[l]);
    if (!(await claimAlert(token.id, COL[level], also))) continue;
    await notify(c, d, token, "near", ahead, { sms: claim.includes(5), eta: expected(c, d, tokens, token, Date.now()) });
  }
}

export const scheduleAlerts = (c: ClinicRow, d: DoctorRow) => later(() => runAlerts(c, d));

export interface IssueInput {
  name: string;
  mobile: string | null;
  source: "online" | "guest" | "nurse" | "walkin";
  ipHash: string | null;
  day: string;
  slotAt: string | null;
  /** The desk adds an extra token even when the day is full or the queue is closed. */
  force?: boolean;
}

/** Puts the number that matches the booked time on a new token. A problem here never loses the booking. */
async function numberByTime(d: DoctorRow, token: TokenRow): Promise<void> {
  try {
    const [hours, days, tokens] = await Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, token.day, token.day), tokensOfDoctorDay(d.id, token.day)]);
    const others = tokens.filter((t) => t.id !== token.id);
    const n = wantedNumber(token.day, d.consult_minutes, windowsFor(token.day, hours, days), token.slot_at, token.number, others);
    if (n === token.number) return;
    for (const t of others) if (t.number === n && t.status === "cancelled") await setTokenNumber(t.id, releasedNumber(t.id, t.number));
    await setTokenNumber(token.id, n);
    token.number = n;
  } catch (e) {
    console.error("token numbering failed", e);
  }
}

export async function issueToken(c: ClinicRow, d: DoctorRow, input: IssueInput): Promise<{ ok: true; token: TokenRow } | { ok: false; error: string }> {
  // Every token and booking passes here. On hold, or without a demo / subscription, none is given. Dates are checked in the database.
  const state = clinicState(c, input.day);
  if (state === "hold" || state === "pending" || state === "deleted" || state === "nosub") return { ok: false, error: "NOT_ACTIVE" };
  // every way of taking a token passes here: a doctor on leave gets none, not even for the waiting list
  if (dayKind(input.day, [], await daysOfDoctor(d.id, input.day, input.day)) === "leave") return { ok: false, error: "ON_LEAVE" };
  if (pauseKind(input.source) === "online" && (await doctorOnlineStopped(c.id, d.id))) return { ok: false, error: "PAUSED" };
  // a pause is only about today's
  if (input.day === todayIST() && (await doctorPaused(c.id, d.id, input.day))[pauseKind(input.source)]) return { ok: false, error: "PAUSED" };
  let force = Boolean(input.force);
  const call = (mobile: string | null = input.mobile) =>
    rpc<RpcResult<"token">>("issue_token", {
      p_clinic: c.id,
      p_doctor: d.id,
      p_day: input.day,
      p_name: input.name,
      p_mobile: mobile,
      p_source: input.source,
      p_ip: null, // no limit on how many tokens one phone or network takes
      p_code: newTokenCode(),
      p_slot: input.slotAt,
      ...(force ? { p_force: true } : {}),
    });
  let r: RpcResult<"token">;
  try {
    r = await call();
  } catch (e) {
    // The random link code collided with an existing one (practically never). Try once more with a new code.
    if (e instanceof DbError && (e.status === 409 || e.body.includes("23505"))) r = await call();
    else throw e;
  }
  // The daily limit grows by the extra tokens the clinic added for that day, and the waiting list does not use it up.
  if (!r.ok && r.error === "FULL") {
    const extra = extraCount(await doctorExtra(c.id, d.id), input.day);
    if ((await tokensOfDoctorDay(d.id, input.day)).filter(countsToLimit).length < d.max_per_day + extra) {
      force = true;
      r = await call();
    }
  }
  // The database refuses a second token on one number. There is no such limit here: the token is issued without the
  // number, which is then written onto it.
  let family = false;
  if (!r.ok && r.error === "ALREADY" && input.mobile) {
    r = await call(null);
    family = true;
  }
  if (!r.ok) return { ok: false, error: r.error };
  const token = r.token as TokenRow;
  if (family) {
    await setTokenMobile(token.id, input.mobile as string);
    token.mobile = input.mobile;
  }
  await numberByTime(d, token);

  later(async () => {
    if (token.mobile) await upsertUser(token.mobile); // the patient can now log in with this number
    // a time still far away claims nothing: those alerts are due when it comes near
    if (token.day === todayIST() && !farFromSlot(token.slot_at, Date.now())) {
      // A patient who joins a short line is already "near": do not send an alert straight after the booking message.
      const ahead = aheadOf(await tokensOfDoctorDay(d.id, token.day), token.id);
      if (ahead !== null) {
        const reached = LEVELS.filter((l: Level) => ahead <= l);
        if (reached.length) await claimAlert(token.id, COL[reached[0]], reached.slice(1).map((l) => COL[l]));
      }
    }
    await notify(c, d, token, "booked");
  });
  return { ok: true, token };
}

/** Books a slot after checking it against the doctor's timetable, leaves and the slots already taken. */
export async function bookSlot(
  c: ClinicRow,
  d: DoctorRow,
  input: { name: string; mobile: string | null; slotAt: string; source: "online" | "guest" | "nurse" | "walkin"; ipHash: string | null },
): Promise<{ ok: true; token: TokenRow } | { ok: false; error: string }> {
  const at = new Date(input.slotAt);
  if (Number.isNaN(at.getTime())) return { ok: false, error: "INVALID_INPUT" };
  const { day } = istParts(at.toISOString());
  const today = todayIST();
  if (day < today || day > addDays(today, input.source === "nurse" ? STAFF_BOOK_DAYS : bookingWindow(c.advance_days))) return { ok: false, error: "SLOT_UNAVAILABLE" };
  if (c.valid_till && c.valid_till < day) return { ok: false, error: "EXPIRED" };
  if (c.valid_from && c.valid_from > day) return { ok: false, error: "NOT_STARTED" };
  if ((await closedDaysOf(c.id, day, day)).length) return { ok: false, error: "CLINIC_CLOSED" };
  const [hours, days, booked] = await Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, day, day), bookedSlots(d.id, day, day)]);
  // The desk may still book the slot that is running right now; a patient needs 5 minutes of notice.
  const lead = input.source === "nurse" || input.source === "walkin" ? -(d.consult_minutes - 1) : 5;
  const slots = slotsFor(day, d.consult_minutes, [...windowsFor(day, hours, days), ...extraWindows(await doctorExtra(d.clinic_id, d.id), day)], booked.map((b) => b.slot_at), Date.now(), lead);
  if (!isFreeSlot(slots, input.slotAt)) return { ok: false, error: "SLOT_UNAVAILABLE" };
  return issueToken(c, d, { name: input.name, mobile: input.mobile, source: input.source, ipHash: input.ipHash, day, slotAt: new Date(input.slotAt).toISOString() });
}

/** The next free slot of today, or null. `leadMin` is the notice needed before it starts. */
async function nextSlot(d: DoctorRow, day: string, leadMin: number, tokens: TokenRow[]): Promise<JoinPlan | null> {
  const [hours, days, booked] = await Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, day, day), bookedSlots(d.id, day, day)]);
  const now = Date.now();
  const brk = d.break_from && d.break_until ? { from: new Date(d.break_from).getTime(), until: new Date(d.break_until).getTime() } : null;
  const taken = booked.map((b) => b.slot_at);
  const used = new Set(taken.map((x) => new Date(x).getTime()));
  // cancelled times nobody has booked again: the next patient without a picked time gets one of these first
  const freed = [...new Set(tokens.filter((t) => t.status === "cancelled" && t.slot_at && !used.has(new Date(t.slot_at).getTime())).map((t) => new Date(t.slot_at as string).toISOString()))];
  const input = {
    day, windows: [...windowsFor(day, hours, days), ...extraWindows(await doctorExtra(d.clinic_id, d.id), day)], consult: d.consult_minutes, bookedAt: taken,
    waitingTs: waitingOrder(tokens).map((t) => t.queue_ts), serving: servingToken(tokens) !== null,
    avg: avgServiceMinutes(tokens, d.consult_minutes), brk, breakMinutes: breakMinutesLeft(d, now), nowMs: now, leadMin,
  };
  const plan = planJoin({ ...input, windows: slotWindows(day, d.consult_minutes, freed) }) ?? planJoin(input);
  if (plan) return plan;
  // nothing left in the timetable, but a cancellation made room: after the last slot
  const last = afterLastSlot(input, freed);
  return last ? planJoin({ ...input, windows: [...input.windows, last] }) : null;
}

/** Can a patient join today without picking a time, and which slot would they get? null = not now. */
export async function queueOffer(c: ClinicRow, d: DoctorRow): Promise<JoinPlan | null> {
  const day = todayIST();
  if (!d.active || d.queue_state !== "open" || !isLive(c, day)) return null;
  if ((await closedDaysOf(c.id, day, day)).length) return null;
  if (dayKind(day, [], await daysOfDoctor(d.id, day, day)) === "leave") return null;
  const tokens = await tokensOfDoctorDay(d.id, day);
  if (tokens.filter(countsToLimit).length >= d.max_per_day + extraCount(await doctorExtra(c.id, d.id), day)) return null;
  return nextSlot(d, day, 5, tokens);
}

/** Gives the next free slot. If somebody else takes it in the same moment, the one after it is tried. */
async function takeNextSlot(c: ClinicRow, d: DoctorRow, input: Omit<IssueInput, "day" | "slotAt">, leadMin: number) {
  const day = todayIST();
  let r: Awaited<ReturnType<typeof issueToken>> = { ok: false, error: "NO_SLOT" };
  for (let i = 0; i < 3; i++) {
    const plan = await nextSlot(d, day, leadMin, await tokensOfDoctorDay(d.id, day));
    if (!plan) return { ok: false as const, error: "NO_SLOT" };
    r = await issueToken(c, d, { ...input, day, slotAt: plan.from });
    if (r.ok) {
      // a problem here never loses the booking
      await setAutoTime(r.token.id).catch(() => undefined);
      r.token.auto_time = true;
    }
    if (r.ok || r.error !== "SLOT_TAKEN") break;
  }
  return r;
}

/** The patient picked no time: they get the next free slot of today. */
export async function bookNext(
  c: ClinicRow,
  d: DoctorRow,
  input: { name: string; mobile: string; source: "online" | "guest"; ipHash: string | null },
): Promise<{ ok: true; token: TokenRow } | { ok: false; error: string }> {
  if ((await doctorOnlineStopped(c.id, d.id)) || (await doctorPaused(c.id, d.id, todayIST())).online) return { ok: false, error: "PAUSED" };
  if (!(await queueOffer(c, d))) return { ok: false, error: "QUEUE_UNAVAILABLE" };
  return takeNextSlot(c, d, input, 5);
}

/**
 * A patient standing at the desk gets the next free slot (one that has just started counts).
 * A doctor with no timetable today has no slots: a plain token. `extra` goes to the end of the line.
 */
export async function bookWalkIn(
  c: ClinicRow,
  d: DoctorRow,
  input: { name: string; mobile: string | null; extra: boolean },
): Promise<{ ok: true; token: TokenRow } | { ok: false; error: string }> {
  const day = todayIST();
  const who = { name: input.name, mobile: input.mobile, source: "walkin" as const, ipHash: null };
  if (input.extra) {
    const last = Math.max(Date.now(), ...waitingOrder(await tokensOfDoctorDay(d.id, day)).map((t) => new Date(t.queue_ts).getTime()));
    const r = await issueToken(c, d, { ...who, day, slotAt: null, force: true });
    if (r.ok) {
      await setQueueTs(r.token.id, new Date(last + 1000).toISOString());
      await setWaitlist(r.token.id);
      // its own numbers: W1, W2 … (tried again if two are added in the same moment)
      for (let i = 0; i < 3; i++) {
        const n = nextWaitNumber(await tokensOfDoctorDay(d.id, day));
        if (await setTokenNumber(r.token.id, n).then(() => true, () => false)) {
          r.token.number = n;
          break;
        }
      }
      r.token.waitlist = true;
    }
    return r;
  }
  if (d.queue_state !== "open") return { ok: false, error: "CLOSED" };
  const [hours, days] = await Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, day, day)]);
  if (!windowsFor(day, hours, days).length) return issueToken(c, d, { ...who, day, slotAt: null });
  return takeNextSlot(c, d, who, -(d.consult_minutes - 1));
}

export type StaffAction = "next" | "call" | "done" | "skip" | "cancel" | "requeue";

export async function applyAction(c: ClinicRow, d: DoctorRow, action: StaffAction, tokenId: number | null): Promise<{ ok: true; token: TokenRow | null } | { ok: false; error: string }> {
  let r: RpcResult<"serving"> | RpcResult<"token">;
  if (action === "next" || action === "call") {
    // the patient who was inside is finished by this call
    const todays = await tokensOfDoctorDay(d.id, todayIST());
    const inside = todays.find((t) => t.status === "serving");
    // "next" is worked out here, so that somebody in the line always goes before the waiting list
    const nextId = action === "call" ? tokenId : waitingOrder(todays)[0]?.id ?? null;
    r = await rpc<RpcResult<"serving">>("call_token", { p_clinic: c.id, p_doctor: d.id, p_day: todayIST(), p_token: nextId });
    if (!r.ok) return { ok: false, error: r.error };
    scheduleAlerts(c, d);
    if (inside) later(() => notify(c, d, inside, "done"));
    return { ok: true, token: (r as { serving: TokenRow | null }).serving };
  }
  if (tokenId === null) return { ok: false, error: "INVALID_INPUT" };
  r = await rpc<RpcResult<"token">>("token_action", { p_clinic: c.id, p_token: tokenId, p_action: action });
  if (!r.ok) return { ok: false, error: r.error };
  if (action === "requeue") {
    // a patient who came late takes their own place again (booked time, else when the token was taken).
    // If their turn has already passed, that place is ahead of everybody waiting, so they go in next.
    const back = (r as { token: TokenRow | null }).token;
    if (back) await setQueueTs(tokenId, back.slot_at ?? back.created_at);
  }
  scheduleAlerts(c, d);
  const token = (r as { token: TokenRow | null }).token;
  if (action === "done" && token) later(() => notify(c, d, token, "done"));
  return { ok: true, token };
}

/** The patient lets `skip` more patients go before them. Returns the new number of patients ahead. */
export async function postponeToken(c: ClinicRow, d: DoctorRow, tokenId: number, skip: number): Promise<{ ok: true; ahead: number | null } | { ok: false; error: string }> {
  const r = await rpc<RpcResult<"token">>("token_postpone", { p_clinic: c.id, p_token: tokenId, p_day: todayIST(), p_skip: skip });
  if (!r.ok) return { ok: false, error: r.error };
  // The patient chose this place on purpose: do not alert for the levels they are already inside.
  const ahead = aheadOf(await tokensOfDoctorDay(d.id, todayIST()), tokenId);
  if (ahead !== null) {
    const reached = LEVELS.filter((l: Level) => ahead <= l);
    if (reached.length) await claimAlert(tokenId, COL[reached[0]], reached.slice(1).map((l) => COL[l]));
  }
  scheduleAlerts(c, d); // everybody who moved up one place may now be due an alert
  return { ok: true, ahead };
}

/** How many patients in the line are told when a break starts or ends: the ones about to be called. */
const NOTIFY_NEXT = 3;

/**
 * The doctor (or the front desk for the doctor) starts a short break: the wait estimates grow by the break length, and the next 3
 * patients are told by push, in the app and SMS. A new break replaces an earlier one.
 */
export async function setBreak(c: ClinicRow, d: DoctorRow, plan: BreakPlan, reason: string | null): Promise<void> {
  await updateDoctor(d.id, { break_from: plan.from, break_until: plan.until, break_reason: reason });
  const until = istParts(plan.until).time;
  later(async () => {
    const end = new Date(plan.until).getTime();
    const next = waitingOrder(await tokensOfDoctorDay(d.id, todayIST())).filter((t) => breakConcerns(t, end)).slice(0, NOTIFY_NEXT);
    for (const t of next) await notify(c, d, t, "break", undefined, { until, mins: plan.minutes });
  });
}

/** The break is over early (or taken back). Returns false when there was none. The next 3 patients are told the queue moves again. */
export async function endBreak(c: ClinicRow, d: DoctorRow): Promise<boolean> {
  if (!breakMinutesLeft(d, Date.now())) return false;
  await updateDoctor(d.id, { break_from: null, break_until: null, break_reason: null });
  later(async () => {
    const next = waitingOrder(await tokensOfDoctorDay(d.id, todayIST())).filter((t) => breakConcerns(t, Date.now())).slice(0, NOTIFY_NEXT);
    for (const t of next) await notify(c, d, t, "resume");
  });
  return true;
}
