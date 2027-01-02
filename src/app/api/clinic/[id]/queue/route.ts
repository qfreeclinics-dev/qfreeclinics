import { clinicAccess, pickDoctor } from "@/lib/access";
import { onlineStopped, pausedOn } from "@/lib/pause";
import { slotsLeft } from "@/lib/slotsLeft";
import { closeOldDays, daysOfDoctor, doctorsOfClinic, tokensOfDoctorDay } from "@/lib/db";
import { cached } from "@/lib/cache";
import { clinicExtras } from "@/lib/extrasOps";
import { appUrl, json } from "@/lib/http";
import { dayKind } from "@/lib/slots";
import { refreshTimes, tvConfig } from "@/lib/settingsOps";
import { todayIST } from "@/lib/time";
import { buildStaffView } from "@/lib/views";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const day = todayIST();
  // the first time the desk is opened on a new day (asked once an hour at most)
  await cached(`olddays:${a.clinic.id}:${day}`, 3_600_000, () => closeOldDays(a.clinic.id, day));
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
    onLeave: d ? dayKind(day, [], await daysOfDoctor(d.id, day, day)) === "leave" : false,
    nextVisit: !extras.nextVisitOff,
    slotBooking: !extras.directBooking,
    onlineStopped: d ? onlineStopped(extras.onlineOff, d.id) : false,
    paused: pausedOn(d ? extras.paused?.[d.id] : undefined, day),
    slotsLeft: d ? await slotsLeft(d, tokens, extras.slots?.[d.id] ?? [], day) : null,
  });
}
