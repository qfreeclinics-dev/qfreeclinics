import { dbEnabled } from "@/lib/db";
import { fail, json } from "@/lib/http";
import { sendReminders } from "@/lib/reminderOps";

/** Called every 10 minutes by the scheduler (vercel.json), which sends CRON_SECRET with the request. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return fail("LOGIN_REQUIRED", 401);
  if (!dbEnabled()) return fail("NO_DB", 503);
  return json({ sent: await sendReminders() });
}
