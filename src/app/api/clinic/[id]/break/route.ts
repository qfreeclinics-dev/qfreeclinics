import { clinicAccess, pickDoctor } from "@/lib/access";
import { planBreak } from "@/lib/brk";
import { fail, json, readJson } from "@/lib/http";
import { allow } from "@/lib/rateLimit";
import { endBreak, setBreak } from "@/lib/queueOps";

/**
 * A short break today (an important call, an emergency patient). The doctor can set it for themselves; the owner and the nurses
 * who handle that doctor can set it too. Body: { doctor?, from?: "HH:MM" (empty = now), to: "HH:MM", reason? }.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const d = await pickDoctor(a, body.doctor);
  if (!d || !d.active) return fail("INVALID_INPUT", 400);
  if (!allow("brk:" + d.id, 8, 3600_000)) return fail("RATE_LIMITED", 429);
  const plan = planBreak(body.from, body.to, Date.now());
  if (!plan) return fail("INVALID_BREAK", 400);
  const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().replace(/[<>]/g, "").slice(0, 80) : null;
  await setBreak(a.clinic, d, plan, reason);
  return json({ ok: true, minutes: plan.minutes });
}

/** Ends the break now. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  const d = await pickDoctor(a, body?.doctor ?? new URL(req.url).searchParams.get("doctor"));
  if (!d) return fail("INVALID_INPUT", 400);
  return (await endBreak(a.clinic, d)) ? json({ ok: true }) : fail("BAD_STATE", 409);
}
