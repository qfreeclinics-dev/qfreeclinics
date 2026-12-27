// While the site is under maintenance, everything shows the maintenance page, except for the super admin
// and for the clinics listed for testing.
import { NextResponse, type NextRequest } from "next/server";
import { isSuper } from "@/lib/access";
import { dbEnabled, doctorById, getClinic, tokenByCode } from "@/lib/db";
import { alwaysOpen, pathTarget, underMaintenance } from "@/lib/maintenance";
import { maintenance } from "@/lib/maintenanceOps";
import { readSession, SESSION_COOKIE } from "@/lib/session";

/** Remembers, on a tester's phone, the testing clinic they opened: pages like "My appointments" name no clinic. */
const TEST_COOKIE = "ct_test";

async function slugOf(path: string): Promise<string | null> {
  const x = pathTarget(path);
  if (!x) return null;
  if ("slug" in x) return x.slug;
  const clinicId = "clinicId" in x ? x.clinicId : "code" in x ? (await tokenByCode(x.code))?.clinic_id : (await doctorById(x.doctorId))?.clinic_id;
  return clinicId ? (await getClinic(clinicId))?.slug ?? "" : "";
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (!dbEnabled() || alwaysOpen(path)) return NextResponse.next();
  const m = await maintenance();
  if (!underMaintenance(m)) return NextResponse.next();

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session && isSuper(session.mobile)) return NextResponse.next();

  if (m.testers.length) {
    const slug = await slugOf(path).catch(() => "");
    if (slug === null) {
      const known = req.cookies.get(TEST_COOKIE)?.value ?? (session?.clinicId ? (await getClinic(session.clinicId))?.slug : undefined);
      if (known && m.testers.includes(known)) return NextResponse.next();
    } else if (m.testers.includes(slug)) {
      const res = NextResponse.next();
      res.cookies.set(TEST_COOKIE, slug, { path: "/", maxAge: 86400, sameSite: "lax", httpOnly: true });
      return res;
    }
  }

  if (path.startsWith("/api/")) return NextResponse.json({ error: "MAINTENANCE" }, { status: 503 });
  return NextResponse.rewrite(new URL("/maintenance", req.url), { status: 503 });
}

export const config = {
  // pictures, scripts and the app's own files are never blocked
  matcher: ["/((?!_next|brand/|.*\\.(?:png|jpg|svg|ico|js|css|txt|webmanifest)$).*)"],
};
