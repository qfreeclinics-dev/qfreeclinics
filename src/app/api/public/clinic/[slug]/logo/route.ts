import { dbEnabled, getClinicBySlug, getLogo } from "@/lib/db";
import { fail } from "@/lib/http";
import { decodeLogo } from "@/lib/logo";
import { isSlug } from "@/lib/validate";

/** The clinic logo as a real image. The page asks for it with ?v=<logo version>, so it can be cached for a long time. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!dbEnabled() || !isSlug(slug)) return fail("NOT_FOUND", 404);
  const c = await getClinicBySlug(slug);
  if (!c || c.status === "pending" || !c.logo_version) return fail("NOT_FOUND", 404);
  const img = decodeLogo(await getLogo(c.id));
  if (!img) return fail("NOT_FOUND", 404);
  return new Response(img.bytes as BodyInit, {
    headers: { "Content-Type": img.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
