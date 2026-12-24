import { doctorEditAccess, doctorOf } from "@/lib/access";
import { setDoctorPhoto } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { cleanLogo } from "@/lib/logo";

/** The owner, or the doctor for their own record, sets the profile picture: { photo: "data:image/jpeg;base64,..." } or { photo: null } to remove it. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; did: string }> }) {
  const { id, did } = await ctx.params;
  const a = await doctorEditAccess(req, id, did);
  if (!a.ok) return a.res;
  const d = await doctorOf(a.clinic.id, did);
  if (!d) return fail("NOT_FOUND", 404);
  const body = await readJson(req);
  if (!body || body.photo === undefined) return fail("INVALID_JSON", 400);
  if (body.photo === null) {
    await setDoctorPhoto(d.id, null);
    return json({ ok: true });
  }
  const photo = cleanLogo(body.photo); // same rules as the logo: png / jpeg / webp, small, checked bytes
  if (!photo) return fail("INVALID_LOGO", 400);
  await setDoctorPhoto(d.id, photo);
  return json({ ok: true });
}
