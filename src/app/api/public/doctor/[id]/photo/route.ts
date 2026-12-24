import { dbEnabled, doctorById, getClinic, getDoctorPhoto } from "@/lib/db";
import { fail } from "@/lib/http";
import { decodeLogo } from "@/lib/logo";

/** A doctor's profile picture as a real image (the page asks with ?v=<photoVersion>, so it is cached for a long time). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!dbEnabled() || !Number.isInteger(id) || id <= 0) return fail("NOT_FOUND", 404);
  const d = await doctorById(id);
  const c = d && d.photo_version ? await getClinic(d.clinic_id) : null;
  if (!d || !c || c.status === "pending" || !d.active) return fail("NOT_FOUND", 404);
  const img = decodeLogo(await getDoctorPhoto(d.id));
  if (!img) return fail("NOT_FOUND", 404);
  return new Response(img.bytes as BodyInit, {
    headers: { "Content-Type": img.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
