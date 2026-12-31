import { clinicAccess, pickDoctor } from "@/lib/access";
import { changeExtras } from "@/lib/extrasOps";
import { fail, json, readJson } from "@/lib/http";
import { setPause } from "@/lib/pause";
import { todayIST } from "@/lib/time";

/** `{ doctorId, kind: "online" | "walkin", on }`: stops or restarts today's tokens taken that way. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  const d = body ? await pickDoctor(a, body.doctorId) : null;
  if (!body || !d) return fail("NOT_FOUND", 404);
  const { kind, on } = body;
  if ((kind !== "online" && kind !== "walkin") || typeof on !== "boolean") return fail("INVALID_INPUT", 400);
  await changeExtras(a.clinic.id, (x) => ({ ...x, paused: { ...x.paused, [d.id]: setPause(x.paused?.[d.id], todayIST(), kind, on) } }));
  return json({ ok: true });
}
