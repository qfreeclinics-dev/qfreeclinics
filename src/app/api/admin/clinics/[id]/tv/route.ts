import { superAccess } from "@/lib/access";
import { getClinic } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { saveTvConfig, tvConfig } from "@/lib/settingsOps";

async function clinicId(idText: string) {
  const id = Number(idText);
  return Number.isInteger(id) && id > 0 && (await getClinic(id, true)) ? id : null;
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const id = await clinicId((await ctx.params).id);
  return id ? json(await tvConfig(id)) : fail("NOT_FOUND", 404);
}

/** `{ on, sec }` for this clinic's waiting-room TV. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const id = await clinicId((await ctx.params).id);
  if (!id) return fail("NOT_FOUND", 404);
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  return json(await saveTvConfig(id, body));
}
