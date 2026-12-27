import { after } from "next/server";
import { superAccess } from "@/lib/access";
import { getClinicBySlug } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { cleanMaintenance } from "@/lib/maintenance";
import { maintenance, readMaintenance, saveMaintenance, tellOwners } from "@/lib/maintenanceOps";

export async function GET(req: Request) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  return json(await maintenance());
}

/** `{ on, until, testers }`: `until` and `testers` (comma separated clinic codes) may be empty. */
export async function POST(req: Request) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const m = cleanMaintenance(body);
  // a mistyped code would leave the tester locked out, so every code must be a clinic
  const typed = String(body.testers ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  for (const slug of typed) if (!m.testers.includes(slug) || !(await getClinicBySlug(slug))) return fail("UNKNOWN_CLINIC", 400);
  if (m.on && m.until && Date.parse(m.until) <= Date.now()) return fail("PAST_TIME", 400);
  const before = await readMaintenance();
  await saveMaintenance(m);
  // only when it is switched on or off, not when the time or the testing clinics are edited
  if (before.on !== m.on) after(() => tellOwners(m).catch((e) => console.error("maintenance push failed", e)));
  return json(m);
}
