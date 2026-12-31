import { dbEnabled } from "@/lib/db";
import { fail, json } from "@/lib/http";
import { sendReminders } from "@/lib/reminderOps";

/** Called every 10 minutes (supabase/reminder-cron.sql) and once a day by vercel.json, both sending CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return fail("LOGIN_REQUIRED", 401);
  if (!dbEnabled()) return fail("NO_DB", 503);
  return json({ sent: await sendReminders() });
}
