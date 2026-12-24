import { doctorEditAccess, doctorOf } from "@/lib/access";
import { daysOfDoctor, openTokensOn, setDay } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { validWindowInput } from "@/lib/slots";
import { addDays, todayIST } from "@/lib/time";

/**
 * The calendar for one date (owner, or the doctor for their own record): mode "leave" (day off), "custom" (own hours for that date, `windows`) or "reset"
 * (back to the weekly timetable). Existing bookings are not cancelled; `affected` says how many are still open.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; did: string }> }) {
  const { id, did } = await ctx.params;
  const a = await doctorEditAccess(req, id, did);
  if (!a.ok) return a.res;
  const d = await doctorOf(a.clinic.id, did);
  if (!d) return fail("NOT_FOUND", 404);
  const body = await readJson(req);
  const day = typeof body?.day === "string" ? body.day : "";
  if (!body || !/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) return fail("INVALID_INPUT", 400);
  const today = todayIST();
  if (day < today || day > addDays(today, 120)) return fail("INVALID_INPUT", 400);
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 80).replace(/[<>]/g, "") : null;

  // A doctor's own leave goes through a request the owner approves (so booked patients are handled). Own hours are still free to change.
  if (a.self) {
    if (body.mode === "leave") return fail("USE_LEAVE_REQUEST", 403);
    if ((await daysOfDoctor(d.id, day, day)).some((x) => x.kind === "leave")) return fail("USE_LEAVE_REQUEST", 403);
  }

  if (body.mode === "leave") await setDay(d.id, day, [{ kind: "leave", start_time: null, end_time: null, note }]);
  else if (body.mode === "reset") await setDay(d.id, day, []);
  else if (body.mode === "custom") {
    if (!Array.isArray(body.windows) || body.windows.length < 1 || body.windows.length > 4) return fail("INVALID_INPUT", 400);
    const rows = [];
    for (const w of body.windows as Record<string, unknown>[]) {
      const v = validWindowInput(w?.start, w?.end);
      if (!v) return fail("INVALID_INPUT", 400);
      rows.push({ kind: "custom" as const, start_time: v.start, end_time: v.end, note });
    }
    await setDay(d.id, day, rows);
  } else return fail("INVALID_INPUT", 400);

  const affected = body.mode === "reset" ? 0 : (await openTokensOn(d.id, day)).length;
  return json({ ok: true, affected });
}
