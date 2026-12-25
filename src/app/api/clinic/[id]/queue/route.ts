import { clinicAccess, pickDoctor } from "@/lib/access";
import { daysOfDoctor, doctorsOfClinic, hoursOfDoctor, tokensOfDoctorDay } from "@/lib/db";
import { cached } from "@/lib/cache";
import { extraCount, extraWindows } from "@/lib/extra";
import { clinicExtras } from "@/lib/extrasOps";
import { dayKind, slotsFor, windowsFor } from "@/lib/slots";
import type { DoctorRow, TokenRow } from "@/lib/types";
import type { ExtraSlots } from "@/lib/extra";
import { appUrl, json } from "@/lib/http";
import { refreshTimes, tvConfig } from "@/lib/settingsOps";
import { todayIST } from "@/lib/time";
import { buildStaffView } from "@/lib/views";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const day = todayIST();
  // A doctor-login sees only their own queue, a nurse only the doctors she handles.
  const doctors = (await doctorsOfClinic(a.clinic.id)).filter((x) => (a.doctorId === null || x.id === a.doctorId) && (!a.allowed || a.allowed.includes(x.id)));
  const want = new URL(req.url).searchParams.get("doctor");
  const d = want ? await pickDoctor(a, want) : doctors.find((x) => x.active) ?? doctors[0] ?? null;
  const tokens = d ? await tokensOfDoctorDay(d.id, day) : [];
  const extras = await clinicExtras(a.clinic.id);
  return json({
    ...buildStaffView(a.clinic, doctors, d, tokens, a.role, `${appUrl()}/c/${a.clinic.slug}`, day),
    refreshSec: (await refreshTimes()).staff,
    tvOn: (await tvConfig(a.clinic.id)).on,
    extras: { appName: extras.appName ?? "", specialities: extras.specialities ?? "" },
    slotsLeft: d ? await slotsLeft(d, tokens, extras.slots?.[d.id] ?? [], day) : null,
  });
}

/** Tokens that can still be booked today. null when the doctor has no session today. */
async function slotsLeft(d: DoctorRow, tokens: TokenRow[], extra: ExtraSlots[], day: string): Promise<number | null> {
  // the timetable rarely changes and this screen asks often
  const [hours, days] = await cached(`hours:${d.id}:${day}`, 60_000, () => Promise.all([hoursOfDoctor(d.id), daysOfDoctor(d.id, day, day)]));
  const windows = [...windowsFor(day, hours, days), ...extraWindows(extra, day)];
  if (!d.active || dayKind(day, hours, days) === "leave" || !windows.length) return null;
  const live = tokens.filter((t) => t.status !== "cancelled");
  const booked = live.flatMap((t) => (t.slot_at ? [t.slot_at] : []));
  const free = slotsFor(day, d.consult_minutes, windows, booked, Date.now()).filter((s) => s.free).length;
  return Math.max(0, Math.min(free, d.max_per_day + extraCount(extra, day) - live.length));
}
