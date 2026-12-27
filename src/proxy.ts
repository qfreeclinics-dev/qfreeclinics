// While the site is under maintenance, everything shows the maintenance page, except for the super admin
// and for the clinics listed for testing.
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { isSuper } from "@/lib/access";
import { dbEnabled, doctorById, getClinic, staffOfMobile, tokenByCode } from "@/lib/db";
import { alwaysOpen, pathTarget, underMaintenance } from "@/lib/maintenance";
import { endIfOver, maintenance } from "@/lib/maintenanceOps";
import { readSession, SESSION_COOKIE } from "@/lib/session";

/** The clinic this phone opened last: pages like "My appointments" name no clinic. */
const SEEN_COOKIE = "ct_seen";

async function slugOf(path: string): Promise<string | null> {
  const x = pathTarget(path);
  if (!x) return null;
  if ("slug" in x) return x.slug;
  const clinicId = "clinicId" in x ? x.clinicId : "code" in x ? (await tokenByCode(x.code))?.clinic_id : (await doctorById(x.doctorId))?.clinic_id;
  return clinicId ? (await getClinic(clinicId))?.slug ?? "" : "";
}

export async function proxy(req: NextRequest, event: NextFetchEvent) {
  const path = req.nextUrl.pathname;
  if (!dbEnabled() || alwaysOpen(path)) return NextResponse.next();
  const m = await maintenance();
  if (!underMaintenance(m)) {
    // the time has passed: the first visit switches it off and tells the owners
    if (m.on) event.waitUntil(endIfOver().catch((e) => console.error("maintenance end failed", e)));
    return NextResponse.next();
  }

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session && isSuper(session.mobile)) return NextResponse.next();

  // the clinic this request is about; for pages that name none, the one seen or logged in to last
  const named = await slugOf(path).catch(() => "");
  const slug = named ?? req.cookies.get(SEEN_COOKIE)?.value ?? (session?.clinicId ? (await getClinic(session.clinicId).catch(() => null))?.slug : undefined) ?? "";
  const remember = (res: NextResponse) => {
    if (named) res.cookies.set(SEEN_COOKIE, named, { path: "/", maxAge: 86400, sameSite: "lax", httpOnly: true });
    return res;
  };
  if (slug && m.testers.includes(slug)) return remember(NextResponse.next());

  if (path.startsWith("/api/")) return NextResponse.json({ error: "MAINTENANCE" }, { status: 503 });
  const page = new URL("/maintenance", req.url);
  // owners get the plain page; everybody else also gets their clinic's card, to reach it by phone
  const owner = path === "/owner" || (session ? (await staffOfMobile(session.mobile).catch(() => [])).some((s) => s.role === "owner") : false);
  if (slug && !owner) page.searchParams.set("clinic", slug);
  return remember(NextResponse.rewrite(page, { status: 503 }));
}

export const config = {
  // pictures, scripts and the app's own files are never blocked
  matcher: ["/((?!_next|brand/|.*\\.(?:png|jpg|svg|ico|js|css|txt|webmanifest)$).*)"],
};
