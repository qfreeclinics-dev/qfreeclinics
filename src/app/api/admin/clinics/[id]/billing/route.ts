import { superAccess } from "@/lib/access";
import { checkPayment, checkPlan, recentMonths } from "@/lib/billing";
import { billingReport, monthDue } from "@/lib/billingOps";
import { addPayment, deletePayment, getClinic, listPayments, updateClinic } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { todayIST } from "@/lib/time";

async function load(idText: string) {
  const id = Number(idText);
  if (!Number.isInteger(id) || id <= 0) return null;
  return getClinic(id, true);
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const c = await load((await ctx.params).id);
  if (!c) return fail("NOT_FOUND", 404);
  return json(await billingReport(c, todayIST()));
}

/**
 * Two kinds of body:
 *  { kind: "plan", billingType: "standard" | "per_token" | null, billingRate }  sets the subscription;
 *  { kind: "payment", month, discount?, amount_paid, mode, reference?, note?, paid_on }  records a payment.
 * The amount due is always worked out here from the plan and the tokens, never taken from the form.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const c = await load((await ctx.params).id);
  if (!c) return fail("NOT_FOUND", 404);
  const body = await readJson(req);
  if (!body) return fail("INVALID_JSON", 400);
  const today = todayIST();

  if (body.kind === "plan") {
    const p = checkPlan(body);
    if (!p) return fail("INVALID_INPUT", 400, { field: "billingRate" });
    await updateClinic(c.id, { billing_type: p.type, billing_rate: p.rate });
    return json({ ok: true });
  }

  if (body.kind === "payment") {
    if (!c.billing_type || c.billing_rate === null) return fail("NO_PLAN", 409);
    const thisMonth = today.slice(0, 7);
    const allowed = recentMonths(thisMonth, 36);
    const month = typeof body.month === "string" ? body.month : "";
    if (!allowed.includes(month) && month !== nextMonth(thisMonth)) return fail("INVALID_INPUT", 400, { field: "month" });
    const payments = await listPayments(c.id);
    const d = await monthDue(c, month, thisMonth, payments);
    const chk = checkPayment(body, d.due);
    if ("error" in chk) return fail(chk.error, 400, { field: chk.field });
    if (chk.value.paid_on > today) return fail("INVALID_INPUT", 400, { field: "paid_on" });
    const row = await addPayment({
      clinic_id: c.id,
      month,
      billing_type: c.billing_type,
      rate: c.billing_rate,
      tokens_counted: d.tokens,
      amount_due: d.due,
      discount: chk.value.discount,
      amount_paid: chk.value.amount_paid,
      mode: chk.value.mode,
      reference: chk.value.reference,
      note: chk.value.note,
      paid_on: chk.value.paid_on,
      created_by: a.mobile,
    });
    return json({ ok: true, payment: row });
  }
  return fail("INVALID_INPUT", 400);
}

/** Removes a payment that was entered by mistake. Body: { id }. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await superAccess(req);
  if (!a.ok) return a.res;
  const c = await load((await ctx.params).id);
  if (!c) return fail("NOT_FOUND", 404);
  const body = await readJson(req);
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) return fail("INVALID_INPUT", 400);
  await deletePayment(c.id, id);
  return json({ ok: true });
}

function nextMonth(m: string): string {
  const y = Number(m.slice(0, 4));
  const mo = Number(m.slice(5, 7));
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}
