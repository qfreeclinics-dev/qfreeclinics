import { farFromSlot } from "./reminder.ts";
// The queue rules, kept free of any database or framework code so they can be tested.

export type TokenStatus = "waiting" | "serving" | "done" | "skipped" | "cancelled";

export interface QTok {
  id: number;
  number: number;
  status: TokenStatus;
  /** Time the token joined (or re-joined) the line. The line is ordered by this, then by id. */
  queue_ts: string;
  called_at: string | null;
  finished_at: string | null;
  mobile?: string | null;
  slot_at?: string | null;
  source?: string;
  /** Added by the desk with "Add to waiting list". */
  waitlist?: boolean;
  auto_time?: boolean; // the system gave the slot, the patient did not pick it
  n5_sent_at?: string | null;
  n3_sent_at?: string | null;
  n1_sent_at?: string | null;
  called_sent_at?: string | null;
}

const byLine = (a: QTok, b: QTok) => {
  const d = new Date(a.queue_ts).getTime() - new Date(b.queue_ts).getTime();
  return d !== 0 ? d : a.id - b.id;
};

/**
 * An extra patient, on the waiting list: the desk said so. Without that mark (a database not updated yet),
 * a walk-in with no time on a day that runs on booked times.
 */
export const isExtra = (t: QTok, today: QTok[]) => t.waitlist === true || (t.source === "walkin" && !t.slot_at && today.some((x) => x.slot_at));

/** Does this token use up one of the day's tokens? Cancelled ones do not, and the waiting list is over and above the limit. */
export const countsToLimit = (t: QTok) => t.status !== "cancelled" && !t.waitlist;

/** Waiting patients in the order they will be called: the line first, then the waiting list (extra patients). */
export function waitingOrder<T extends QTok>(tokens: T[]): T[] {
  return tokens.filter((t) => t.status === "waiting").sort((a, b) => Number(isExtra(a, tokens)) - Number(isExtra(b, tokens)) || byLine(a, b));
}

export function servingToken<T extends QTok>(tokens: T[]): T | null {
  return tokens.find((t) => t.status === "serving") ?? null;
}

/**
 * The doctor is seeing patients right now: somebody is inside, or came out in the last 15 minutes. A morning session that
 * ended before a break does not count, so a later patient is never asked to come while nobody is there.
 */
export const doctorActive = (tokens: QTok[], nowMs: number) =>
  tokens.some((t) => t.status === "serving" || (t.status === "done" && Boolean(t.finished_at) && nowMs - new Date(t.finished_at as string).getTime() <= 15 * 60000));

/** How many waiting patients are before this token. null when the token is not waiting. */
export function aheadOf(tokens: QTok[], id: number): number | null {
  const i = waitingOrder(tokens).findIndex((t) => t.id === id);
  return i < 0 ? null : i;
}

const SESSION_GAP_MIN = 45;

/**
 * Today's real visit lengths of the session going on now (last 10): a longer gap, such as the afternoon rest, starts a new
 * session, so an evening is not timed by how the morning went.
 */
function sessionVisits(tokens: QTok[]): number[] {
  const time = (iso: string) => new Date(iso).getTime();
  const gap = (from: string, to: string) => time(to) - time(from) > SESSION_GAP_MIN * 60000;
  let run: QTok[] = [];
  for (const t of tokens.filter((x) => x.status === "done" && x.called_at && x.finished_at).sort((a, b) => time(a.finished_at as string) - time(b.finished_at as string))) {
    if (run.length && gap(run[run.length - 1].finished_at as string, t.called_at as string)) run = [];
    run.push(t);
  }
  const inside = tokens.find((t) => t.status === "serving" && t.called_at);
  if (inside && run.length && gap(run[run.length - 1].finished_at as string, inside.called_at as string)) run = [];
  return run
    .map((t) => (time(t.finished_at as string) - time(t.called_at as string)) / 60000)
    .filter((m) => m >= 0.5 && m <= 60)
    .slice(-10);
}

/** Average minutes a patient spends with the doctor. Falls back to the clinic setting until this session has 3 visits. */
export function avgServiceMinutes(tokens: QTok[], fallback: number): number {
  const mins = sessionVisits(tokens);
  if (mins.length < 3) return fallback;
  const avg = mins.reduce((s, m) => s + m, 0) / mins.length;
  return Math.min(45, Math.max(1, Math.round(avg * 10) / 10));
}

/** True when the average comes from real visits (3 or more), not from the clinic setting. */
export const hasActualAverage = (tokens: QTok[]) => sessionVisits(tokens).length >= 3;

/** Minutes the patient is running late against the booked time: 0 when on time or less than 5 minutes off. */
export function delayMinutes(slotAtIso: string | null, nowMs: number, waitMinutes: number): number {
  if (!slotAtIso) return 0;
  const late = Math.round((nowMs + waitMinutes * 60000 - new Date(slotAtIso).getTime()) / 60000);
  return late >= 5 ? late : 0;
}

/** Rough waiting time in minutes, rounded up to 5. 0 means "you are next / go in". */
export function estimateWaitMinutes(ahead: number, avg: number, hasServing: boolean, breakMinutes = 0): number {
  const m = (ahead + (hasServing ? 0.5 : 0)) * avg;
  if (m <= 0 && breakMinutes <= 0) return 0;
  return Math.max(5, Math.ceil((Math.max(0, m) + Math.max(0, breakMinutes)) / 5) * 5);
}

export interface Summary {
  serving: number | null;
  waiting: number;
  done: number;
  skipped: number;
  cancelled: number;
  issued: number;
  lastNumber: number;
}

export function summarize(tokens: QTok[]): Summary {
  const s = servingToken(tokens);
  return {
    serving: s ? s.number : null,
    waiting: tokens.filter((t) => t.status === "waiting").length,
    done: tokens.filter((t) => t.status === "done").length,
    skipped: tokens.filter((t) => t.status === "skipped").length,
    cancelled: tokens.filter((t) => t.status === "cancelled").length,
    issued: tokens.filter((t) => t.status !== "cancelled").length,
    lastNumber: tokens.reduce((m, t) => (t.number < 10000 ? Math.max(m, t.number) : m), 0),
  };
}

export type Level = 5 | 3 | 1;
export const LEVELS: Level[] = [5, 3, 1];

/** The smallest alert level reached with `ahead` patients in front (5, 3 or 1), or null when more than 5 are ahead. */
/** "Move my turn back": at least this many patients are let go first, so it is offered only when that many are behind. */
export const MIN_LATER = 5;

export function levelFor(ahead: number | null): Level | null {
  if (ahead === null) return null;
  const reached = LEVELS.filter((l) => ahead <= l);
  return reached.length ? reached[reached.length - 1] : null;
}
const flagOf = (t: QTok, l: Level) => (l === 5 ? t.n5_sent_at : l === 3 ? t.n3_sent_at : t.n1_sent_at);

/**
 * Which alerts are due now. Patients are told when 5, 3 and 1 patient is ahead of them.
 * If the line jumps (for example from 6 to 2 ahead), only the smallest level reached is sent, and the bigger levels
 * are marked as sent too (`claim`), so nobody gets three messages at once.
 */
export function pickAlerts<T extends QTok>(tokens: T[], nowMs: number = Date.now()): { called: T[]; near: { token: T; ahead: number; level: Level; claim: Level[] }[] } {
  const called = tokens.filter((t) => t.status === "serving" && t.mobile && !t.called_sent_at);
  const near: { token: T; ahead: number; level: Level; claim: Level[] }[] = [];
  const active = doctorActive(tokens, nowMs);
  waitingOrder(tokens).forEach((token, ahead) => {
    if (!token.mobile) return;
    if (token.waitlist) return; // no time to promise them: they are told when called
    if (farFromSlot(token.slot_at, nowMs)) return; // not yet: nothing is claimed, so it is sent when their time is near
    if (!active && token.slot_at) return; // doctor not there: the booked time stands
    const reached = LEVELS.filter((l) => ahead <= l);
    if (!reached.length) return;
    const level = reached[reached.length - 1]; // LEVELS is 5,3,1 so the last one reached is the smallest
    if (flagOf(token, level)) return;
    near.push({ token, ahead, level, claim: reached.filter((l) => !flagOf(token, l)) });
  });
  return { called, near };
}

/** Doctors that no active nurse handles. A nurse with doctor_ids = null handles every doctor. */
export function uncoveredDoctors<D extends { id: number }>(doctors: D[], nurses: { active: boolean; doctor_ids: number[] | null }[]): D[] {
  const active = nurses.filter((n) => n.active);
  return doctors.filter((d) => !active.some((n) => !n.doctor_ids || n.doctor_ids.includes(d.id)));
}
