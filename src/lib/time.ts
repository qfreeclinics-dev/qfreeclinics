// All "today" decisions use Indian time (UTC+5:30), so token numbers restart at midnight in India.
const IST_MS = 330 * 60000;

export function todayIST(nowMs: number = Date.now()): string {
  return new Date(nowMs + IST_MS).toISOString().slice(0, 10);
}

/** First day of the month in Indian time, as an ISO timestamp (used for the monthly SMS count). */
export function monthStartIso(nowMs: number = Date.now()): string {
  const d = new Date(nowMs + IST_MS);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST_MS).toISOString();
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The app shows every date as 31-12-2026. Takes an ISO day ("2026-12-31") or a longer ISO text starting with it. */
export const dmy = (day: string): string => (/^\d{4}-\d{2}-\d{2}/.test(day) ? `${day.slice(8, 10)}-${day.slice(5, 7)}-${day.slice(0, 4)}` : day);
