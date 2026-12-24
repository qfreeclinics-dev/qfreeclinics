/** Billing: a clinic pays either a fixed monthly amount (standard) or a rate per token (per_token). The month is the 1st to the last day. */

export type BillingType = "standard" | "per_token";
export const PAY_MODES = ["upi", "cash", "bank", "card", "cheque", "other"] as const;
export type PayMode = (typeof PAY_MODES)[number];

export interface PaymentRow {
  id: number;
  clinic_id: number;
  month: string;
  billing_type: BillingType;
  rate: number;
  tokens_counted: number;
  amount_due: number;
  discount: number;
  amount_paid: number;
  mode: PayMode;
  reference: string | null;
  note: string | null;
  paid_on: string;
  created_by: string | null;
  created_at: string;
}

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export const validMonth = (m: unknown): m is string => typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

/** First day of the month and the first day of the next month (the end is not included). */
export function monthBounds(month: string): { from: string; to: string } {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return { from: `${month}-01`, to: `${ny}-${String(nm).padStart(2, "0")}-01` };
}

/** The last `n` months ending with `thisMonth`, newest first. */
export function recentMonths(thisMonth: string, n: number): string[] {
  let y = Number(thisMonth.slice(0, 4));
  let m = Number(thisMonth.slice(5, 7));
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}

/** Tokens that are billed: everything except skipped and cancelled. */
export function billableTokens(counts: { status: string; n: number }[]): number {
  return counts.filter((c) => c.status !== "skipped" && c.status !== "cancelled").reduce((s, c) => s + Number(c.n), 0);
}

/** What the clinic owes for a month before any discount. No plan set means nothing is due. */
export function amountDue(type: BillingType | null, rate: number | null, tokens: number): number {
  if (!type || rate === null) return 0;
  return round2(type === "standard" ? rate : rate * tokens);
}

export interface MonthSummary {
  month: string;
  tokens: number;
  due: number;
  discount: number;
  paid: number;
  balance: number;
  status: "paid" | "part" | "unpaid" | "nodue";
}

/** One month: what is due now, minus the discounts and payments recorded for it. */
export function summarizeMonth(month: string, due: number, tokens: number, payments: PaymentRow[]): MonthSummary {
  const mine = payments.filter((p) => p.month === month);
  const discount = round2(mine.reduce((s, p) => s + Number(p.discount), 0));
  const paid = round2(mine.reduce((s, p) => s + Number(p.amount_paid), 0));
  const balance = round2(due - discount - paid);
  const status = due === 0 && !mine.length ? "nodue" : balance <= 0 ? "paid" : paid > 0 || discount > 0 ? "part" : "unpaid";
  return { month, tokens, due, discount, paid, balance, status };
}

export interface PaymentInput {
  month: string;
  discount: number;
  amount_paid: number;
  mode: PayMode;
  reference: string | null;
  note: string | null;
  paid_on: string;
}

const money = (v: unknown, max = 10_000_000): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max ? round2(n) : null;
};
const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Checks the payment form. `due` is what the server worked out for that month; the discount may not exceed it. */
export function checkPayment(body: Record<string, unknown>, due: number): { value: PaymentInput } | { error: "INVALID_INPUT" | "DISCOUNT_TOO_BIG"; field: string } {
  if (!validMonth(body.month)) return { error: "INVALID_INPUT", field: "month" };
  const discount = body.discount === undefined || body.discount === "" ? 0 : money(body.discount);
  if (discount === null) return { error: "INVALID_INPUT", field: "discount" };
  if (discount > due) return { error: "DISCOUNT_TOO_BIG", field: "discount" };
  const paid = money(body.amount_paid);
  if (paid === null || (paid === 0 && discount === 0)) return { error: "INVALID_INPUT", field: "amount_paid" };
  if (!PAY_MODES.includes(body.mode as PayMode)) return { error: "INVALID_INPUT", field: "mode" };
  const d = body.paid_on;
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) return { error: "INVALID_INPUT", field: "paid_on" };
  return { value: { month: body.month, discount, amount_paid: paid, mode: body.mode as PayMode, reference: text(body.reference, 60), note: text(body.note, 200), paid_on: d } };
}

/** The plan fields the super admin sets: type and rate, or both empty to clear. */
export function checkPlan(body: Record<string, unknown>): { type: BillingType | null; rate: number | null } | null {
  const t = body.billingType;
  if (t === null || t === "" || t === undefined) return { type: null, rate: null };
  if (t !== "standard" && t !== "per_token") return null;
  const rate = money(body.billingRate, 1_000_000);
  if (rate === null) return null;
  return { type: t, rate };
}
