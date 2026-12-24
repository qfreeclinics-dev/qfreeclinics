import { isSuper, onlyDeletedClinics } from "@/lib/access";
import { clinicsByIds, dbEnabled, staffOfMobile } from "@/lib/db";
import { json } from "@/lib/http";
import { getSession } from "@/lib/session";

export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return json({ mobile: null });
  if (!dbEnabled()) return json({ mobile: s.mobile, name: s.name, isSuper: isSuper(s.mobile), clinics: [] });
  // a login made before the clinic was deleted stops counting too
  if (await onlyDeletedClinics(s.mobile)) return json({ mobile: null });
  const mine = (await staffOfMobile(s.mobile)).filter((m) => m.active);
  const clinics = await clinicsByIds(mine.map((m) => m.clinic_id));
  return json({
    mobile: s.mobile,
    name: s.name,
    isSuper: isSuper(s.mobile),
    clinics: clinics.map((c) => ({ id: c.id, name: c.name, slug: c.slug, district: c.district, status: c.status, role: mine.find((m) => m.clinic_id === c.id)?.role })),
  });
}
