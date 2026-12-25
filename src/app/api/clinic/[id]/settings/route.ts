import { clinicAccess } from "@/lib/access";
import { updateClinic } from "@/lib/db";
import { changeExtras } from "@/lib/extrasOps";
import { fail, json, readJson } from "@/lib/http";
import { parseClinic } from "@/lib/validate";

/** The owner edits the clinic's public details. Plan limits can only be changed by the super admin. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const p = parseClinic({ ...body, max_doctors: undefined, max_nurses: undefined }, true);
  if ("error" in p) return fail(p.error, 400, { field: p.field });
  if (!Object.keys(p.value).length) return fail("INVALID_INPUT", 400);
  await updateClinic(a.clinic.id, p.value);
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : undefined);
  const appName = text(body.app_name, 30);
  const specialities = text(body.specialities, 300);
  if (appName !== undefined || specialities !== undefined) {
    await changeExtras(a.clinic.id, (x) => ({ ...x, appName: appName ?? x.appName, specialities: specialities ?? x.specialities }));
  }
  return json({ ok: true });
}
