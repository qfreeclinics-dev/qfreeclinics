// The next_visits table. Until supabase/next-visits.sql has been run, reads answer null and the screens stay as before.
import { DbError, rest } from "./db.ts";
import { isBooked, type NextVisit, type VisitToken } from "./nextVisit.ts";
import { addDays } from "./time.ts";

const COLS = "id,clinic_id,doctor_id,mobile,name,due_on,reason,created_by,created_at";
const q = encodeURIComponent;

export const noTable = (e: unknown) => e instanceof DbError && /PGRST205|42P01/.test(e.body) && e.body.includes("next_visits");

async function rows(filter: string): Promise<NextVisit[] | null> {
  try {
    const res = await rest(`next_visits?${filter}&cancelled_at=is.null&select=${COLS}&order=due_on.asc&limit=500`);
    return (await res.json()) as NextVisit[];
  } catch (e) {
    if (noTable(e)) return null;
    throw e;
  }
}

export const visitsOfMobile = (mobile: string, from: string, clinicId?: number) => rows(`mobile=eq.${q(mobile)}&due_on=gte.${from}${clinicId ? `&clinic_id=eq.${clinicId}` : ""}`);
export const visitsOfClinic = (clinicId: number, from: string) => rows(`clinic_id=eq.${clinicId}&due_on=gte.${from}`);
export const visitsDueOn = (days: string[]) => rows(`due_on=in.(${days.join(",")})&mobile=not.is.null`);

/** The next visit the desk noted at (or after) this token's visit, for the same person. */
export async function visitNotedFor(t: { clinic_id: number; mobile: string | null; name: string; created_at: string }, today: string): Promise<NextVisit | null> {
  if (!t.mobile) return null;
  const list = await rows(`clinic_id=eq.${t.clinic_id}&mobile=eq.${q(t.mobile)}&created_by=eq.staff&created_at=gte.${q(t.created_at)}&due_on=gt.${today}`);
  const same = (a: string) => a.trim().toLowerCase() === t.name.trim().toLowerCase();
  return (list ?? []).filter((v) => same(v.name)).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
}

/** A person may have several visits coming. Only the same one noted again (doctor and date) replaces the old entry. */
export async function addVisit(v: Omit<NextVisit, "id" | "created_at">): Promise<void> {
  if (v.mobile) await cancelVisits(`clinic_id=eq.${v.clinic_id}&doctor_id=eq.${v.doctor_id}&due_on=eq.${v.due_on}&mobile=eq.${q(v.mobile)}&name=ilike.${q(v.name.replace(/[*%_\\]/g, " "))}`);
  await rest("next_visits", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(v) });
}

async function cancelVisits(filter: string): Promise<number> {
  const res = await rest(`next_visits?${filter}&cancelled_at=is.null`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ cancelled_at: new Date().toISOString() }) });
  return ((await res.json()) as unknown[]).length;
}
/** `owner` limits whose it may be: a patient's number, or the clinic (and its doctors). */
export const cancelVisit = (id: number, owner: string) => cancelVisits(`id=eq.${id}&${owner}`);

export async function moveVisit(id: number, mobile: string, due_on: string): Promise<boolean> {
  const res = await rest(`next_visits?id=eq.${id}&mobile=eq.${q(mobile)}&cancelled_at=is.null`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ due_on, reminded_before_at: null, reminded_day_at: null }) });
  return ((await res.json()) as unknown[]).length === 1;
}

/** true only for the one caller that may send this reminder. */
export async function claimReminder(id: number, column: "reminded_before_at" | "reminded_day_at"): Promise<boolean> {
  const res = await rest(`next_visits?id=eq.${id}&${column}=is.null`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ [column]: new Date().toISOString() }) });
  return ((await res.json()) as unknown[]).length === 1;
}

/** Which of these visits already have a token: one query for the whole list. */
export async function bookedVisits(clinicId: number, visits: NextVisit[]): Promise<Set<number>> {
  const mine = visits.filter((v) => v.clinic_id === clinicId && v.mobile);
  if (!mine.length) return new Set();
  const days = mine.map((v) => v.due_on).sort();
  const res = await rest(`tokens?clinic_id=eq.${clinicId}&mobile=in.(${[...new Set(mine.map((v) => v.mobile))].join(",")})&day=gte.${addDays(days[0], -7)}&day=lte.${addDays(days[days.length - 1], 7)}&status=neq.cancelled&select=mobile,name,day,created_at&limit=2000`);
  const tokens = (await res.json()) as VisitToken[];
  return new Set(mine.filter((v) => isBooked(v, tokens)).map((v) => v.id));
}

export async function visitToken(clinicId: number, tokenId: number): Promise<{ name: string; mobile: string | null } | null> {
  const res = await rest(`tokens?id=eq.${tokenId}&clinic_id=eq.${clinicId}&select=name,mobile&limit=1`);
  return ((await res.json()) as { name: string; mobile: string | null }[])[0] ?? null;
}
