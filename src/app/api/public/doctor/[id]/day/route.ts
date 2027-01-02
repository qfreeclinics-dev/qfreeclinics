import { dbEnabled, doctorById } from "@/lib/db";
import { clientIp, fail, json } from "@/lib/http";
import { dayState } from "@/lib/nextVisitOps";
import { allow } from "@/lib/rateLimit";

/** Is the doctor there on that day? ok | closed | leave | off. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const day = new URL(req.url).searchParams.get("day") ?? "";
  if (!allow("dd:" + clientIp(req), 120)) return fail("RATE_LIMITED", 429);
  if (!dbEnabled()) return fail("NO_DB", 503);
  if (!Number.isInteger(id) || id <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("INVALID_INPUT", 400);
  const d = await doctorById(id);
  if (!d) return fail("NOT_FOUND", 404);
  return json({ state: await dayState(d.clinic_id, d.id, day) });
}
