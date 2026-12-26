import { ImageResponse } from "next/og";
import { dbEnabled, getClinicBySlug, getLogo } from "@/lib/db";
import { fail } from "@/lib/http";
import { decodeLogo } from "@/lib/logo";
import { isSlug } from "@/lib/validate";

const SIZES = [180, 192, 512];

/** The clinic logo as a PNG app icon of an exact size (?s=). Phones do not take every uploaded image type as an icon. */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!dbEnabled() || !isSlug(slug)) return fail("NOT_FOUND", 404);
  const c = await getClinicBySlug(slug);
  if (!c || c.status === "pending" || !c.logo_version) return fail("NOT_FOUND", 404);
  const logo = await getLogo(c.id);
  const img = decodeLogo(logo);
  if (!logo || !img) return fail("NOT_FOUND", 404);
  const asked = Number(new URL(req.url).searchParams.get("s"));
  const size = SIZES.includes(asked) ? asked : 512;
  const headers = { "Cache-Control": "public, max-age=31536000, immutable" };
  // the image maker cannot read webp: that one is sent as it is
  if (img.mime === "image/webp") return new Response(img.bytes as BodyInit, { headers: { ...headers, "Content-Type": img.mime } });
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#fff" }}>
        <img src={logo} width={size} height={size} style={{ objectFit: "contain" }} />
      </div>
    ),
    { width: size, height: size, headers },
  );
}
