import { shownNumber } from "@/lib/numbering";
import { dbEnabled, historyOfMobile, upcomingOfMobile } from "@/lib/db";
import { fail, json } from "@/lib/http";
import { istParts } from "@/lib/slots";
import { getSession } from "@/lib/session";
import { todayIST } from "@/lib/time";

const PAGE = 20;

/** The logged-in patient's own appointments: upcoming first, then the history one page at a time (?offset=20 for the next page). */
export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return fail("LOGIN_REQUIRED", 401);
  if (!dbEnabled()) return fail("NO_DB", 503);
  const today = todayIST();
  const offset = Math.min(100000, Math.max(0, Math.floor(Number(new URL(req.url).searchParams.get("offset")) || 0)));
  const [up, hist] = await Promise.all([offset === 0 ? upcomingOfMobile(s.mobile, today) : Promise.resolve([]), historyOfMobile(s.mobile, today, offset, PAGE)]);
  const row = (t: (typeof up)[number]) => ({
    code: t.code,
    number: shownNumber(t.number),
    name: t.name,
    day: t.day,
    time: t.slot_at ? istParts(t.slot_at).time : null,
    status: t.status,
    cancelReason: t.cancel_reason ?? null,
    clinic: t.clinics?.name ?? "",
    clinicSlug: t.clinics?.slug ?? "",
    doctor: t.doctors?.name ?? "",
    speciality: t.doctors?.speciality ?? null,
  });
  return json({ mobile: s.mobile, name: s.name, upcoming: up.map(row), history: hist.rows.map(row), more: hist.more, next: offset + PAGE });
}
