import { dbEnabled, getClinicBySlug, getLogo } from "@/lib/db";
import { clinicExtras } from "@/lib/extrasOps";
import { decodeLogo } from "@/lib/logo";
import { fail } from "@/lib/http";
import { isSlug } from "@/lib/validate";

/** Makes the clinic page installable as its own app (name, icon and start page of this clinic). */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!dbEnabled() || !isSlug(slug)) return fail("NOT_FOUND", 404);
  const c = await getClinicBySlug(slug);
  if (!c || c.status === "pending") return fail("NOT_FOUND", 404);
  const icons: { src: string; sizes: string; type: string; purpose?: string }[] = [];
  // The clinic logo is the only icon when there is one: with our own icons listed too, phones may pick those instead.
  const img = c.logo_version > 0 ? decodeLogo(await getLogo(c.id)) : null;
  if (img) {
    const type = img.mime === "image/webp" ? img.mime : "image/png";
    for (const s of [192, 512]) icons.push({ src: `/api/public/clinic/${slug}/icon?v=${c.logo_version}&s=${s}`, sizes: `${s}x${s}`, type });
  } else {
    icons.push({ src: "/brand/icon.svg", sizes: "any", type: "image/svg+xml" });
    icons.push({ src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" });
  }
  const appName = (await clinicExtras(c.id)).appName || c.name;
  const manifest = {
    name: appName,
    short_name: appName.slice(0, 12),
    description: `Book appointments at ${c.name}`,
    id: `/c/${slug}`,
    start_url: `/c/${slug}?home=1`,
    scope: "/",
    display: "standalone",
    background_color: "#f4f8f8",
    theme_color: "#0d5c63",
    icons,
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
