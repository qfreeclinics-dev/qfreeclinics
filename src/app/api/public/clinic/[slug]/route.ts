import { closedDaysOf, dbEnabled, doctorsOfClinic, getClinicBySlug, hoursOfDoctors, tokensOfClinicDay } from "@/lib/db";
import { clientIp, fail, json } from "@/lib/http";
import { allow } from "@/lib/rateLimit";
import { addDays, todayIST } from "@/lib/time";
import { isSlug } from "@/lib/validate";
import { buildClinicView } from "@/lib/views";
import type { TokenRow } from "@/lib/types";

/** The clinic page's data: details, doctors with their profile and timetable, and the live numbers. No patient information. */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!allow("pc:" + clientIp(req), 120)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  if (!isSlug(slug)) return fail("NOT_FOUND", 404);
  const c = await getClinicBySlug(slug);
  if (!c || c.status === "pending") return fail("NOT_FOUND", 404);
  const day = todayIST();
  const [doctors, tokens, closed] = await Promise.all([doctorsOfClinic(c.id), tokensOfClinicDay(c.id, day), closedDaysOf(c.id, day, addDays(day, 60))]);
  const hours = await hoursOfDoctors(doctors.map((d) => d.id));
  const by: Record<number, TokenRow[]> = {};
  for (const t of tokens) (by[t.doctor_id] ??= []).push(t);
  return json(buildClinicView(c, doctors, by, day, hours, closed));
}
