import { clinicAccess } from "@/lib/access";
import { setLogo } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { cleanLogo } from "@/lib/logo";

/** Owner (or super admin) uploads the logo: body { logo: "data:image/png;base64,..." }, or { logo: null } to remove it. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body || body.logo === undefined) return fail("INVALID_JSON", 400);
  if (body.logo === null) {
    await setLogo(a.clinic.id, null);
    return json({ ok: true });
  }
  const logo = cleanLogo(body.logo);
  if (!logo) return fail("INVALID_LOGO", 400);
  await setLogo(a.clinic.id, logo);
  return json({ ok: true });
}
