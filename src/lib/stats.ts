import { addDays } from "./time.ts";

export interface StatTok {
  doctor_id: number;
  day: string;
  status: "waiting" | "serving" | "done" | "skipped" | "cancelled";
  source: "online" | "guest" | "nurse" | "walkin";
  called_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface Stats {
  from: string;
  to: string;
  total: number;
  done: number;
  cancelled: number;
  skipped: number;
  /** cancelled + skipped as a share of tokens that are no longer open, 0 to 100 */
  lostPercent: number;
  /** average minutes the doctor spent per finished patient, null when unknown */
  avgConsultMinutes: number | null;
  bySource: { online: number; guest: number; nurse: number; walkin: number };
  perDay: { day: string; total: number; done: number }[];
  perDoctor: { doctorId: number; name: string; total: number; done: number; avgConsultMinutes: number | null }[];
}


export const RANGES = ["today", "month", "prev", "custom"] as const;
export type RangeKind = (typeof RANGES)[number];

/** The first and last day (IST, inclusive) the owner asked for, or null when custom dates are not usable. */
export function statRange(kind: string | null, today: string, from?: string | null, to?: string | null): { from: string; to: string } | null {
  const first = today.slice(0, 8) + "01";
  if (kind === "month") return { from: first, to: today };
  if (kind === "prev") {
    const last = addDays(first, -1);
    return { from: last.slice(0, 8) + "01", to: last };
  }
  if (kind !== "custom") return { from: today, to: today };
  const real = (d?: string | null): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
  // at most a year, and not into the future
  if (!real(from) || !real(to) || from > to || to > today || addDays(from, 365) < to) return null;
  return { from, to };
}

/** Minutes between called and finished for one token; ignores missing or absurd values (over 3 hours). */
function consult(t: StatTok): number | null {
  if (!t.called_at || !t.finished_at) return null;
  const m = (Date.parse(t.finished_at) - Date.parse(t.called_at)) / 60000;
  return Number.isFinite(m) && m >= 0 && m <= 180 ? m : null;
}

/** What the database sends: one row per doctor, day, status and source, never one row per token. */
export interface StatRow {
  doctor_id: number;
  day: string;
  status: StatTok["status"];
  source: StatTok["source"];
  n: number;
  /** how many of them have a believable consult time, and the total of those minutes */
  consult_n: number;
  consult_min: number;
}

/** Turns single tokens into the same rows the database sends (used by the tests and by anything that has raw tokens). */
export function toRows(tokens: StatTok[]): StatRow[] {
  const m = new Map<string, StatRow>();
  for (const t of tokens) {
    const k = [t.doctor_id, t.day, t.status, t.source].join("|");
    const r = m.get(k) ?? { doctor_id: t.doctor_id, day: t.day, status: t.status, source: t.source, n: 0, consult_n: 0, consult_min: 0 };
    r.n++;
    const c = consult(t);
    if (c !== null) {
      r.consult_n++;
      r.consult_min += c;
    }
    m.set(k, r);
  }
  return [...m.values()];
}

export function buildStats(tokens: StatTok[], doctors: { id: number; name: string }[], from: string, to: string): Stats {
  return buildStatsFromRows(toRows(tokens), doctors, from, to);
}

const mean = (n: number, sum: number): number | null => (n ? Math.round((sum / n) * 10) / 10 : null);

/** Counts for the owner's stats screen. `from` and `to` are IST days (inclusive); every day in the range appears in perDay. */
export function buildStatsFromRows(all: StatRow[], doctors: { id: number; name: string }[], from: string, to: string): Stats {
  const rows = all.filter((r) => r.day >= from && r.day <= to);
  const sum = (f: (r: StatRow) => boolean, v: (r: StatRow) => number = (r) => r.n) => rows.filter(f).reduce((a, r) => a + v(r), 0);
  const done = sum((r) => r.status === "done");
  const cancelled = sum((r) => r.status === "cancelled");
  const skipped = sum((r) => r.status === "skipped");
  const closed = done + cancelled + skipped;
  const days: Stats["perDay"] = [];
  for (let d = from; d <= to && days.length < 366; d = addDays(d, 1)) {
    days.push({ day: d, total: sum((r) => r.day === d), done: sum((r) => r.day === d && r.status === "done") });
  }
  const src = (s: StatTok["source"]) => sum((r) => r.source === s);
  return {
    from,
    to,
    total: sum(() => true),
    done,
    cancelled,
    skipped,
    lostPercent: closed ? Math.round(((cancelled + skipped) / closed) * 100) : 0,
    avgConsultMinutes: mean(sum(() => true, (r) => r.consult_n), sum(() => true, (r) => r.consult_min)),
    bySource: { online: src("online"), guest: src("guest"), nurse: src("nurse"), walkin: src("walkin") },
    perDay: days,
    perDoctor: doctors.map((d) => ({
      doctorId: d.id,
      name: d.name,
      total: sum((r) => r.doctor_id === d.id),
      done: sum((r) => r.doctor_id === d.id && r.status === "done"),
      avgConsultMinutes: mean(sum((r) => r.doctor_id === d.id, (r) => r.consult_n), sum((r) => r.doctor_id === d.id, (r) => r.consult_min)),
    })),
  };
}
