import { clinicAccess } from "@/lib/access";
import { doctorsOfClinic, statRows } from "@/lib/db";
import { fail, json } from "@/lib/http";
import { buildStatsFromRows, statRange } from "@/lib/stats";
import { todayIST } from "@/lib/time";

/** Owner's numbers. ?range=today (default) | month | prev | custom&from=&to= */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  const q = new URL(req.url).searchParams;
  const r = statRange(q.get("range"), todayIST(), q.get("from"), q.get("to"));
  if (!r) return fail("BAD_RANGE", 400);
  const { from, to } = r;
  const [rows, doctors] = await Promise.all([statRows(a.clinic.id, from, to), doctorsOfClinic(a.clinic.id)]);
  return json(buildStatsFromRows(rows, doctors.filter((d) => !d.deleted_at).map((d) => ({ id: d.id, name: d.name })), from, to));
}
