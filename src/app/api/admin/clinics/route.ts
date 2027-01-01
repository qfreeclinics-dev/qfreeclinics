import { superAccess } from "@/lib/access";
import { addStaff, adminPageCounts, doctorsOfClinic, insertClinic, listClinicsLite, DbError, upsertUser } from "@/lib/db";
import { appUrl, fail, json, readJson } from "@/lib/http";
import { lastSeenByClinic } from "@/lib/lastSeen";
import { clinicState, daysLeft, summarize } from "@/lib/plan";
import { monthStartIso, todayIST } from "@/lib/time";
import { cleanMobile, newClinicCode, parseClinic } from "@/lib/validate";

const FILTERS = ["all", "active", "demo", "hold", "expired", "deleted"] as const;

/**
 * The super admin's list. Filtering, searching and paging happen here, so the phone only ever receives one page
 * (30 clinics, `limit` grows with "Show more"). Counts for that page come from one database call.
 */
export async function GET(req: Request) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const url = new URL(req.url);
  const filter = FILTERS.find((f) => f === url.searchParams.get("filter")) ?? "all";
  const text = (url.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 60);
  const limit = Math.min(300, Math.max(10, Number(url.searchParams.get("limit")) || 30));
  const today0 = todayIST();
  const all = await listClinicsLite();
  const matches = all
    .map((c) => ({ c, state: clinicState(c, today0) }))
    .filter((x) => (filter === "all" ? x.state !== "deleted" : x.state === filter))
    .filter((x) => !text || (x.c.name + " " + x.c.owner_mobile + " " + (x.c.district ?? "") + " " + (x.c.state ?? "")).toLowerCase().includes(text));
  const page = matches.slice(0, limit);
  const counts = new Map((await adminPageCounts(page.map((x) => x.c.id), today0, monthStartIso())).map((r) => [r.clinic_id, r]));
  const seen = await lastSeenByClinic();
  return json({
    today: today0,
    summary: summarize(all, today0),
    total: matches.length,
    more: matches.length > page.length,
    clinics: page.map(({ c, state }) => {
      const n = counts.get(c.id);
      return {
        id: c.id,
        lastSeen: seen.get(c.id) ?? null,
        name: c.name,
        district: c.district,
        stateName: c.state,
        owner_mobile: c.owner_mobile,
        slug: c.slug,
        link: `${appUrl()}/c/${c.slug}`,
        logo_version: c.logo_version,
        status: c.status,
        state,
        plan: c.plan,
        valid_from: c.valid_from,
        valid_till: c.valid_till,
        daysLeft: daysLeft(c, today0),
        deleted_at: c.deleted_at,
        max_doctors: c.max_doctors,
        max_nurses: c.max_nurses,
        doctors: n?.doctors ?? 0,
        inactiveDoctors: n?.inactive_doctors ?? 0,
        nurses: n?.nurses ?? 0,
        inactiveNurses: n?.inactive_nurses ?? 0,
        created_at: c.created_at,
        tokensToday: n?.tokens_today ?? 0,
        smsMonth: n?.sms_month ?? 0,
      };
    }),
  });
}

/** The super admin creates a clinic for an owner's mobile number and sets how many doctors and nurses it may have. */
export async function POST(req: Request) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const owner = cleanMobile(body.ownerMobile);
  if (!owner) return fail("INVALID_MOBILE", 400, { field: "ownerMobile" });
  // Only the name and the limits are set here. The owner adds address, phone and the rest in Settings.
  const p = parseClinic({ name: body.name ?? "", max_doctors: body.max_doctors, max_nurses: body.max_nurses }, true);
  if ("error" in p) return fail(p.error, 400, { field: p.field });
  if (p.value.max_doctors === undefined || p.value.max_nurses === undefined) return fail("INVALID_INPUT", 400, { field: p.value.max_doctors === undefined ? "max_doctors" : "max_nurses" });
  // The short code is random. In the very unlikely case it is already used, try again with a new one.
  let clinic = null;
  for (let i = 0; i < 5 && !clinic; i++) {
    try {
      clinic = await insertClinic({ ...p.value, slug: newClinicCode(), owner_mobile: owner, status: "active", plan: "paid" });
    } catch (e) {
      if (!(e instanceof DbError) || !(e.status === 409 || e.body.includes("23505"))) throw e;
    }
  }
  if (!clinic) return fail("SERVER", 500);
  await upsertUser(owner);
  await addStaff(clinic.id, owner, null, "owner");
  return json({ ok: true, id: clinic.id, slug: clinic.slug, link: `${appUrl()}/c/${clinic.slug}` });
}
