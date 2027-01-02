import { clinicAccess, pickDoctor } from "@/lib/access";
import { closedDaysOf } from "@/lib/db";
import { appUrl, fail, json, readJson } from "@/lib/http";
import { bookSlot, bookWalkIn } from "@/lib/queueOps";
import { istParts } from "@/lib/slots";
import { todayIST } from "@/lib/time";
import { cleanMobile, cleanName } from "@/lib/validate";

const STATUS: Record<string, number> = { NOT_FOUND: 404, NOT_ACTIVE: 403, EXPIRED: 403, NOT_STARTED: 403, CLOSED: 409, NO_SLOT: 409, SLOT_TAKEN: 409, SLOT_UNAVAILABLE: 409, FULL: 409, PAUSED: 409, ON_LEAVE: 409, ALREADY: 409, DOCTOR_INACTIVE: 403 };

/** A patient standing at the desk: the slot of today they chose (`slotAt`), else the next free one. `extra: true` adds them to the end of the line even when the day is full or the queue is closed (the doctor is staying longer). */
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
  const hasMobile = typeof body.mobile === "string" && body.mobile.trim() !== "";
  const mobile = hasMobile ? cleanMobile(body.mobile) : null;
  if (hasMobile && !mobile) return fail("INVALID_MOBILE", 400);
  if ((await closedDaysOf(a.clinic.id, todayIST(), todayIST())).length) return fail("CLINIC_CLOSED", 409);
  const slotAt = body.extra !== true && typeof body.slotAt === "string" && body.slotAt ? body.slotAt : null;
  if (slotAt && d.queue_state !== "open") return fail("CLOSED", 409);
  if (slotAt && istParts(new Date(Date.parse(slotAt) || 0).toISOString()).day !== todayIST()) return fail("SLOT_UNAVAILABLE", 409);
  const r = slotAt
    ? await bookSlot(a.clinic, d, { name, mobile, slotAt, source: "walkin", ipHash: null })
    : await bookWalkIn(a.clinic, d, { name, mobile, extra: body.extra === true });
  if (!r.ok) return fail(r.error, STATUS[r.error] ?? 400);
  return json({ ok: true, number: r.token.number, name: r.token.name, slotTime: r.token.slot_at ? istParts(r.token.slot_at).time : null, mobile: r.token.mobile, link: `${appUrl()}/t/${r.token.code}` });
}
