import { clinicAccess, pickDoctor } from "@/lib/access";
import { setCancelReason } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { applyAction, notify, type StaffAction } from "@/lib/queueOps";
import { after } from "next/server";

const ACTIONS = ["next", "call", "done", "skip", "cancel", "requeue"];

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body || typeof body.action !== "string" || !ACTIONS.includes(body.action)) return fail("INVALID_INPUT", 400);
  const d = await pickDoctor(a, body.doctorId);
  if (!d) return fail("NOT_FOUND", 404);
  const tokenId = typeof body.tokenId === "number" && Number.isInteger(body.tokenId) ? body.tokenId : null;
  if (body.action !== "next" && tokenId === null) return fail("INVALID_INPUT", 400);
  const r = await applyAction(a.clinic, d, body.action as StaffAction, tokenId);
  if (!r.ok) return fail(r.error, r.error === "BAD_STATE" || r.error === "NOT_FOUND" ? 409 : 400);
  if (body.action === "cancel" && tokenId !== null) {
    await setCancelReason(tokenId, "");
    const t = r.token;
    if (t) after(() => notify(a.clinic, d, t, "cancelled").catch((e) => console.error("cancel message failed", e)));
  }
  return json({ ok: true });
}
