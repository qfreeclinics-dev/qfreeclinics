import { superAccess } from "@/lib/access";
import { closeDemoRequest, openDemoRequests } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";

export async function GET(req: Request) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  return json({ requests: await openDemoRequests() });
}

/** `{ id }`: the clinic was contacted, take it off the list. */
export async function POST(req: Request) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const id = Number((await readJson(req))?.id);
  if (!Number.isInteger(id)) return fail("INVALID_INPUT", 400);
  await closeDemoRequest(id);
  return json({ ok: true });
}
