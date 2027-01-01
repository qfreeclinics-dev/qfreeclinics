import { cached } from "@/lib/cache";
import { onlineStopped, pausedOn } from "@/lib/pause";
import type { TokenRow } from "@/lib/types";
import { closedDaysOf, dbEnabled, doctorsOfClinic, getClinicBySlug, hoursOfDoctors, tokensOfClinicDay } from "@/lib/db";
import { clientIp, fail, json } from "@/lib/http";
import { allow } from "@/lib/rateLimit";
import { extraCount } from "@/lib/extra";
import { slotsLeft } from "@/lib/slotsLeft";
import { countsToLimit } from "@/lib/queue";
import { clinicExtras } from "@/lib/extrasOps";
import { refreshTimes, tvConfig } from "@/lib/settingsOps";
import { addDays, todayIST } from "@/lib/time";
import { isSlug } from "@/lib/validate";
import { buildClinicView } from "@/lib/views";
import type { QTok } from "@/lib/queue";

/** The clinic page's data: details, doctors with their profile and timetable, and the live numbers. No patient information. */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!allow("pc:" + clientIp(req), 120)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  if (!isSlug(slug)) return fail("NOT_FOUND", 404);
  // Every open phone asks for this again and again, so the database is read once per 5 seconds, not once per phone.
  const view = await cached(`clinic:${slug}:${todayIST()}`, 5000, () => loadView(slug));
  return view ? json(view) : fail("NOT_FOUND", 404);
}

async function loadView(slug: string) {
  const c = await getClinicBySlug(slug);
  if (!c || c.status === "pending") return null;
  const day = todayIST();
  const [doctors, tokens, closed] = await Promise.all([doctorsOfClinic(c.id), tokensOfClinicDay(c.id, day), closedDaysOf(c.id, day, addDays(day, 60))]);
  const hours = await hoursOfDoctors(doctors.map((d) => d.id));
  const by: Record<number, QTok[]> = {};
  for (const t of tokens) (by[t.doctor_id] ??= []).push(t);
  const view = buildClinicView(c, doctors, by, day, hours, closed);
  const extras = await clinicExtras(c.id);
  for (const v of view.doctors) {
    const d = doctors.find((x) => x.id === v.id)!;
    v.onlineStopped = onlineStopped(extras.onlineOff, v.id);
    v.onlinePaused = !v.onlineStopped && pausedOn(extras.paused?.[v.id], day).online;
    v.left = await slotsLeft(d, (by[v.id] ?? []) as TokenRow[], extras.slots?.[v.id] ?? [], day);
    v.full = (by[v.id] ?? []).filter(countsToLimit).length >= d.max_per_day + extraCount(extras.slots?.[v.id] ?? [], day);
  }
  const listed = [extras.specialities, ...view.doctors.map((v) => v.speciality)].flatMap((s) => (s ?? "").split(","));
  const specialities = [...new Map(listed.map((s) => s.trim()).filter(Boolean).map((s) => [s.toLowerCase(), s])).values()];
  return { ...view, onlineStopped: Boolean(extras.onlineOff?.clinic), appName: extras.appName ?? "", directBooking: Boolean(extras.directBooking), specialities, refreshSec: (await refreshTimes()).clinic, tv: await tvConfig(c.id) };
}
