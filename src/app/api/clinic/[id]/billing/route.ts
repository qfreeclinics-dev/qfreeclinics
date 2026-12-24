import { clinicAccess } from "@/lib/access";
import { billingReport } from "@/lib/billingOps";
import { json } from "@/lib/http";
import { todayIST } from "@/lib/time";

/** The owner sees the clinic's own subscription: plan, months and payments (read only). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await clinicAccess(req, id, true);
  if (!a.ok) return a.res;
  return json(await billingReport(a.clinic, todayIST()));
}
