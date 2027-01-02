// Message texts (SMS, push and in-app). Keep them short. For real SMS, register the same wording as DLT templates
// with {#var#} in place of each {value}.
import { tokenNo } from "./numbering.ts";

export type AlertKind = "booked" | "near" | "called" | "leave" | "break" | "resume" | "closed" | "finished" | "reminder" | "cancelled" | "self_cancelled" | "done";

const T: Record<AlertKind, string> = {
  booked: "{clinic}: {name}, booked with {doctor}, {when}. Token {n}. Track it here: {url}",
  near: "{clinic}: Token {n} with {doctor}. {ahead} patient(s) before you.{eta} Please come to the clinic. {url}",
  called: "{clinic}: Token {n}, it is your turn now with {doctor}. Please go in.",
  break: "{clinic}: {doctor} is on a short break till {until}. Token {n}: please expect about {mins} min delay. {url}",
  resume: "{clinic}: {doctor} is back. Token {n}: the queue is moving again. {url}",
  closed: "{clinic} is closed on {when}. Your token {n} with {doctor} is cancelled. Please book another day. {url}",
  finished: "{clinic}: {doctor} cannot see more patients on {when} ({reason}). Your token {n} is cancelled by the clinic. Please book another day. {url}",
  cancelled: "{clinic}: Your token {n} with {doctor} on {when} is cancelled by the clinic. Please book another day. {url}",
  self_cancelled: "{clinic}: Your token {n} with {doctor} on {when} is cancelled, as you asked. {url}",
  done: "{clinic}: {name}, your visit with {doctor} is done.{next} Thank you for visiting. Get well soon! 🌿",
  reminder: "{clinic}: Reminder. Your time with {doctor} is {when}. Token {n}. Please plan to leave. {url}",
  leave: "{clinic}: {doctor} is on leave on {when}. Your token {n} is cancelled. Please book another day. {url}",
};

/** The reminder when the doctor is behind. */
const REMINDER_LATE = "{clinic}: Reminder. Your time with {doctor} is {when}. Token {n}. The doctor is about {mins} min late.{eta} {url}";

/** Special wording when exactly one patient is ahead, or nobody is. */
const NEAR_ONE = "{clinic}: Token {n} with {doctor}. Only 1 patient before you.{eta} Please be at the door. {url}";
const NEAR_NEXT = "{clinic}: Token {n} with {doctor}. You are next. Please be at the door. {url}";

export type SmsVars = { clinic: string; doctor: string; n: number | string; ahead?: number | string; when?: string; url?: string; until?: string; mins?: number | string; reason?: string; name?: string; next?: string; eta?: string };

export function smsText(kind: AlertKind, v: SmsVars): string {
  let tpl = T[kind];
  if (kind === "near" && Number(v.ahead) === 1) tpl = NEAR_ONE;
  if (kind === "near" && Number(v.ahead) === 0) tpl = NEAR_NEXT;
  if (kind === "reminder" && Number(v.mins) > 0) tpl = REMINDER_LATE;
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => String((k === "n" && typeof v.n === "number" ? tokenNo(v.n) : (v as Record<string, unknown>)[k]) ?? ""));
}
