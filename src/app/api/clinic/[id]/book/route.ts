import { clinicAccess, pickDoctor } from "@/lib/access";
import { appUrl, fail, json, readJson } from "@/lib/http";
import { bookSlot } from "@/lib/queueOps";
import { scheduleStaffAlert } from "@/lib/staffAlerts";
import { cleanMobile, cleanName } from "@/lib/validate";

const STATUS: Record<string, number> = {
  NOT_FOUND: 404, NOT_ACTIVE: 403, EXPIRED: 403, NOT_STARTED: 403, CLINIC_CLOSED: 409, DOCTOR_INACTIVE: 403, FULL: 409, ALREADY: 409, SLOT_TAKEN: 409, SLOT_UNAVAILABLE: 409,
};

/** The nurse books a slot for a patient. With a mobile number the patient gets an account and can log in with an OTP. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const d = await pickDoctor(a, body.doctorId);
  if (!d) return fail("NOT_FOUND", 404);
  const name = cleanName(body.name);
  if (!name) return fail("INVALID_NAME", 400);
  const mobile = cleanMobile(body.mobile);
  if (!mobile) return fail("INVALID_MOBILE", 400);
  if (typeof body.slotAt !== "string") return fail("INVALID_INPUT", 400);
  const r = await bookSlot(a.clinic, d, { name, mobile, slotAt: body.slotAt, source: "nurse", ipHash: null });
  if (!r.ok) return fail(r.error, STATUS[r.error] ?? 400);
  scheduleStaffAlert(a.clinic, d, r.token, a.mobile);
  return json({ ok: true, number: r.token.number, name: r.token.name, mobile: r.token.mobile, link: `${appUrl()}/t/${r.token.code}` });
}
