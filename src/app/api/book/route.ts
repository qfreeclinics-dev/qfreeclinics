import { dbEnabled, doctorById, getClinic, setUserName } from "@/lib/db";
import { clientIp, fail, ipHash, json, readJson } from "@/lib/http";
import { bookNext, bookSlot } from "@/lib/queueOps";
import { allow } from "@/lib/rateLimit";
import { scheduleStaffAlert } from "@/lib/staffAlerts";
import { getSession } from "@/lib/session";
import { cleanName } from "@/lib/validate";

const STATUS: Record<string, number> = {
  NOT_FOUND: 404, NOT_ACTIVE: 403, EXPIRED: 403, NOT_STARTED: 403, CLINIC_CLOSED: 409, DOCTOR_INACTIVE: 403, FULL: 409, PAUSED: 409, ON_LEAVE: 409, ALREADY: 409, SLOT_TAKEN: 409, SLOT_UNAVAILABLE: 409, TOO_MANY: 429, CLOSED: 409, QUEUE_UNAVAILABLE: 409, NO_SLOT: 409,
};

/** A logged-in patient books a slot for themselves (the mobile number is the one they logged in with). */
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  if (!allow("bk:" + s.mobile, 20, 3_600_000) || !allow("bk-ip:" + clientIp(req), 60, 3_600_000)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const name = cleanName(body.name);
  if (!name) return fail("INVALID_NAME", 400);
  if (body.consent !== true) return fail("CONSENT_REQUIRED", 400);
  const doctorId = Number(body.doctorId);
  if (!Number.isInteger(doctorId) || (body.slotAt !== null && typeof body.slotAt !== "string")) return fail("INVALID_INPUT", 400);
  const d = await doctorById(doctorId);
  const c = d ? await getClinic(d.clinic_id) : null;
  if (!d || !c || c.status === "pending") return fail("NOT_FOUND", 404);
  if (s.clinicId && s.clinicId !== c.id) return fail("LOGIN_REQUIRED", 401); // logged in on another clinic's page
  if (c.status !== "active") return fail("NOT_ACTIVE", 403);
  // no time picked: the end of today's line
  const who = { name, mobile: s.mobile, source: "online" as const, ipHash: await ipHash(req) };
  const r = typeof body.slotAt === "string" ? await bookSlot(c, d, { ...who, slotAt: body.slotAt }) : await bookNext(c, d, who);
  if (!r.ok) return fail(r.error, STATUS[r.error] ?? 400);
  scheduleStaffAlert(c, d, r.token, s.mobile);
  await setUserName(s.mobile, name);
  return json({ ok: true, code: r.token.code, number: r.token.number });
}
