import { clinicAccess, pickDoctor } from "@/lib/access";
import { doctorsOfClinic, tokensOfDoctorDay } from "@/lib/db";
import { appUrl, json } from "@/lib/http";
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
  return json(buildStaffView(a.clinic, doctors, d, tokens, a.role, `${appUrl()}/c/${a.clinic.slug}`, day));
}
