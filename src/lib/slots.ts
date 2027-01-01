// Doctor timetable and appointment slots. Pure functions (no database), all in Indian time.
import { to12 } from "./time12.ts";
import type { DayRow, HourRow, Slot } from "./types.ts";

export const hhmm = (t: string): number => {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
};
export const fmt = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** 0 = Sunday ... 6 = Saturday for an ISO date. */
export const weekdayOf = (day: string): number => new Date(day + "T00:00:00Z").getUTCDay();

export const slotIso = (day: string, minutes: number): string => `${day}T${fmt(minutes)}:00+05:30`;

export interface Window {
  start: number;
  end: number;
  /** Minutes between slots, when not the doctor's usual time per patient. */
  step?: number;
}

export type DayKind = "leave" | "custom" | "weekly" | "off";

/** How the doctor's day is made: a leave, custom hours, the normal weekly hours, or a weekly day off. */
export function dayKind(day: string, hours: HourRow[], days: DayRow[]): DayKind {
  const mine = days.filter((d) => d.day === day);
  if (mine.some((d) => d.kind === "leave")) return "leave";
  if (mine.some((d) => d.kind === "custom")) return "custom";
  return hours.some((h) => h.weekday === weekdayOf(day)) ? "weekly" : "off";
}

export function windowsFor(day: string, hours: HourRow[], days: DayRow[]): Window[] {
  const kind = dayKind(day, hours, days);
  if (kind === "leave" || kind === "off") return [];
  const rows =
    kind === "custom"
      ? days.filter((d) => d.day === day && d.kind === "custom").map((d) => ({ s: d.start_time as string, e: d.end_time as string }))
      : hours.filter((h) => h.weekday === weekdayOf(day)).map((h) => ({ s: h.start_time, e: h.end_time }));
  return rows.map((r) => ({ start: hhmm(r.s), end: hhmm(r.e) })).sort((a, b) => a.start - b.start);
}

/**
 * All slots of a day. A slot is `consult` minutes long and must fit inside a window.
 * `bookedAt` are ISO timestamps of slots already taken. A slot that starts before now + leadMin is not free.
 */
export function slotsFor(day: string, consult: number, windows: Window[], bookedAt: string[], nowMs: number, leadMin = 0): Slot[] {
  const taken = new Set(bookedAt.map((x) => new Date(x).getTime()));
  const out: Slot[] = [];
  for (const w of windows) {
    const step = w.step ?? consult;
    for (let m = w.start; m + step <= w.end; m += step) {
      const at = slotIso(day, m);
      const ms = new Date(at).getTime();
      if (out.some((s) => s.at === at)) continue; // overlapping windows
      out.push({ time: fmt(m), at, free: !taken.has(ms) && ms >= nowMs + leadMin * 60000 });
    }
  }
  return out.sort((a, b) => (a.at < b.at ? -1 : 1));
}

/** True when the ISO time is one of the day's free slots. */
export function isFreeSlot(slots: Slot[], atIso: string): boolean {
  const ms = new Date(atIso).getTime();
  return slots.some((s) => s.free && new Date(s.at).getTime() === ms);
}

/** The IST date and "HH:MM" of an ISO timestamp. */
export function istParts(iso: string): { day: string; time: string } {
  const d = new Date(new Date(iso).getTime() + 330 * 60000).toISOString();
  return { day: d.slice(0, 10), time: d.slice(11, 16) };
}

export function validWindowInput(start: unknown, end: unknown): { start: string; end: string } | null {
  const ok = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  if (!ok(start) || !ok(end) || hhmm(start) >= hhmm(end)) return null;
  return { start, end };
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Mon–Sat 09:00–13:00, 17:00–20:00" from a weekly timetable. Days with the same windows are grouped. */
export function formatHours(hours: HourRow[]): string {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const text = (wd: number) =>
    hours
      .filter((h) => h.weekday === wd)
      .sort((a, b) => hhmm(a.start_time) - hhmm(b.start_time))
      .map((h) => `${to12(h.start_time)}–${to12(h.end_time)}`)
      .join(", ");
  // days with the same timings share one entry, consecutive ones as a range: "Mon–Tue, Thu 9:00 AM–12:00 PM"
  const groups = new Map<string, { from: number; to: number }[]>();
  order.forEach((wd, i) => {
    const t = text(wd);
    if (!t) return;
    const runs = groups.get(t) ?? [];
    const last = runs[runs.length - 1];
    if (last && last.to === i - 1) last.to = i;
    else runs.push({ from: i, to: i });
    groups.set(t, runs);
  });
  const name = (i: number) => DAY_NAMES[order[i]];
  return [...groups]
    .map(([t, runs]) => `${runs.map((r) => (r.from === r.to ? name(r.from) : `${name(r.from)}–${name(r.to)}`)).join(", ")} ${t}`)
    .join("; ");
}
