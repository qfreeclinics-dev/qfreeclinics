import { superAccess } from "@/lib/access";
import { fail, json, readJson } from "@/lib/http";
import { refreshTimes, saveRefreshTimes } from "@/lib/settingsOps";

export async function GET(req: Request) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  return json(await refreshTimes());
}

/** `{ staff, clinic, token }` in seconds. */
export async function POST(req: Request) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  return json(await saveRefreshTimes(body));
}
