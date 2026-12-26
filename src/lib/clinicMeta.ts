// Name and icon of a clinic in the page itself: the phone reads them when "Install app" / "Add to Home Screen" is used.
import type { Metadata } from "next";
import { dbEnabled, getClinicBySlug } from "./db.ts";
import { clinicExtras } from "./extrasOps.ts";
import { isSlug } from "./validate.ts";

export async function clinicMetadata(slug: string): Promise<Metadata> {
  try {
    if (!dbEnabled() || !isSlug(slug)) return {};
    const c = await getClinicBySlug(slug);
    if (!c || c.status === "pending") return {};
    const name = (await clinicExtras(c.id)).appName || c.name;
    const icon = (s: number) => `/api/public/clinic/${slug}/icon?v=${c.logo_version}&s=${s}`;
    return {
      title: name,
      manifest: `/api/public/clinic/${slug}/manifest?v=${c.logo_version}`,
      appleWebApp: { capable: true, title: name, statusBarStyle: "black-translucent" },
      ...(c.logo_version > 0 ? { icons: { icon: icon(192), apple: icon(180) } } : {}),
    };
  } catch (e) {
    console.error("clinic metadata failed", e);
    return {}; // the page still opens, with the app's own name and icon
  }
}
