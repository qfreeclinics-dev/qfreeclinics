import { clinicAccess } from "@/lib/access";
import { markNotificationsRead, notificationsOf } from "@/lib/db";
import { json } from "@/lib/http";

/** The bell of an owner, doctor or nurse: this clinic's booking and leave messages to them, last two days. */
async function mine(mobile: string, clinicId: number) {
  const home = `/clinic/${clinicId}`;
  const since = Date.now() - 48 * 3600000;
  return (await notificationsOf(mobile)).filter((n) => (n.url === home || n.url?.startsWith(home + "/")) && new Date(n.created_at).getTime() >= since);
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await clinicAccess(req, (await ctx.params).id);
  if (!a.ok) return a.res;
  const list = await mine(a.mobile, a.clinic.id);
  return json({ unread: list.filter((n) => !n.read_at).length, notifications: list });
}

/** Marks them as read. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await clinicAccess(req, (await ctx.params).id);
  if (!a.ok) return a.res;
  await markNotificationsRead(a.mobile, (await mine(a.mobile, a.clinic.id)).map((n) => n.id));
  return json({ ok: true });
}
