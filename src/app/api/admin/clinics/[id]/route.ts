import { superAccess } from "@/lib/access";
import { changeOwner, enforceLimits, getClinic, staffOfClinic, updateClinic, upsertUser } from "@/lib/db";
import { changeExtras, clinicExtras } from "@/lib/extrasOps";
import { appUrl, fail, json, readJson } from "@/lib/http";
import { checkDates, clinicState, daysLeft } from "@/lib/plan";
import { todayIST } from "@/lib/time";
import { cleanMobile, parseClinic } from "@/lib/validate";

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

async function load(idText: string) {
  const id = Number(idText);
  if (!Number.isInteger(id) || id <= 0) return null;
  return getClinic(id, true); // the super admin may also see a deleted clinic (to restore it)
}

/** One clinic for the admin edit page. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const c = await load((await ctx.params).id);
  if (!c) return fail("NOT_FOUND", 404);
  const today = todayIST();
  const staff = await staffOfClinic(c.id);
  return json({
    clinic: { ...c, link: `${appUrl()}/c/${c.slug}`, stateName: c.state, state: clinicState(c, today), daysLeft: daysLeft(c, today) },
    today,
    appName: (await clinicExtras(c.id)).appName ?? "",
    directBooking: Boolean((await clinicExtras(c.id)).directBooking),
    nextVisit: !(await clinicExtras(c.id)).nextVisitOff,
    doctors: staff.filter((s) => s.role === "doctor").length,
    nurses: staff.filter((s) => s.role === "nurse").length,
  });
}

/**
 * Change details, the doctor / nurse limits, the plan (demo or paid) and its dates, or the owner's number.
 * `action`: hold (stop bookings, nothing is lost), resume, delete (hidden for everybody, can be restored), restore.
 * A lower limit makes the last-added doctors and nurses inactive.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const c = await load((await ctx.params).id);
  if (!c) return fail("NOT_FOUND", 404);
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const patch: Record<string, unknown> = {};

  if (body.action !== undefined) {
    if (body.action === "hold") patch.status = "suspended";
    else if (body.action === "resume") patch.status = "active";
    else if (body.action === "delete") patch.deleted_at = new Date().toISOString();
    else if (body.action === "restore") patch.deleted_at = null;
    else return fail("INVALID_INPUT", 400);
  }
  if (body.status !== undefined) {
    if (body.status !== "pending" && body.status !== "active" && body.status !== "suspended") return fail("INVALID_INPUT", 400);
    patch.status = body.status;
  }
  const plan = body.plan === undefined ? c.plan : body.plan;
  if (plan !== "demo" && plan !== "paid") return fail("INVALID_INPUT", 400, { field: "plan" });
  const from = body.validFrom === undefined ? c.valid_from : body.validFrom === null || body.validFrom === "" ? null : body.validFrom;
  const till = body.validTill === undefined ? c.valid_till : body.validTill === null || body.validTill === "" ? null : body.validTill;
  if ((from !== null && !isDay(from)) || (till !== null && !isDay(till))) return fail("INVALID_INPUT", 400, { field: from !== null && !isDay(from) ? "validFrom" : "validTill" });
  if (body.plan !== undefined || body.validFrom !== undefined || body.validTill !== undefined) {
    const dates = checkDates(plan, from as string | null, till as string | null);
    if (dates !== "ok") return fail(dates, 400, { field: dates === "BAD_DATES" ? "validTill" : "validFrom" });
    patch.plan = plan;
    patch.valid_from = from;
    patch.valid_till = till;
  }
  const p = parseClinic(body, true);
  if ("error" in p) return fail(p.error, 400, { field: p.field });
  Object.assign(patch, p.value);

  if (body.ownerMobile !== undefined) {
    const owner = cleanMobile(body.ownerMobile);
    if (!owner) return fail("INVALID_MOBILE", 400, { field: "ownerMobile" });
    if (owner !== c.owner_mobile) {
      await upsertUser(owner);
      if ((await changeOwner(c.id, c.owner_mobile, owner)) === "TAKEN") return fail("MOBILE_TAKEN", 409, { field: "ownerMobile" });
    }
  }
  const appName = typeof body.app_name === "string" ? body.app_name.replace(/\s+/g, " ").trim().slice(0, 30) : undefined;
  const direct = typeof body.directBooking === "boolean" ? body.directBooking : undefined;
  const visits = typeof body.nextVisit === "boolean" ? body.nextVisit : undefined;
  if (!Object.keys(patch).length && body.ownerMobile === undefined && appName === undefined && direct === undefined && visits === undefined) return fail("INVALID_INPUT", 400);
  if (Object.keys(patch).length) await updateClinic(c.id, patch);
  if (appName !== undefined || direct !== undefined || visits !== undefined) await changeExtras(c.id, (x) => ({ ...x, appName: appName ?? x.appName, directBooking: direct ?? x.directBooking, nextVisitOff: visits === undefined ? x.nextVisitOff : !visits }));
  const limitsChanged = patch.max_doctors !== undefined || patch.max_nurses !== undefined;
  const result = limitsChanged ? await enforceLimits(c.id) : null;
  return json({ ok: true, ...(result ?? {}) });
}
