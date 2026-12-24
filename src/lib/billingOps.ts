import { amountDue, billableTokens, monthBounds, recentMonths, summarizeMonth, type MonthSummary, type PaymentRow } from "./billing.ts";
import { listPayments, tokenCountsRange } from "./db.ts";
import type { ClinicRow } from "./types.ts";

export interface BillingReport {
  type: ClinicRow["billing_type"];
  rate: number | null;
  thisMonth: string;
  months: MonthSummary[]; // newest first
  payments: PaymentRow[]; // newest first
  totalPaid: number;
}

/** Tokens billed in a month, and what is due for it. A month that is over and already has a payment keeps the amount first recorded, so a later rate change does not rewrite the past. */
export async function monthDue(c: ClinicRow, month: string, thisMonth: string, payments: PaymentRow[]): Promise<{ tokens: number; due: number }> {
  const b = monthBounds(month);
  const tokens = billableTokens(await tokenCountsRange(c.id, b.from, b.to));
  const mine = payments.filter((p) => p.month === month).sort((x, y) => x.id - y.id);
  if (month < thisMonth && mine.length) return { tokens: mine[0].tokens_counted, due: Number(mine[0].amount_due) };
  return { tokens, due: amountDue(c.billing_type, c.billing_rate, tokens) };
}

/** The billing page for one clinic: plan, the last 6 months (and any older month with a payment), and every payment. */
export async function billingReport(c: ClinicRow, today: string): Promise<BillingReport> {
  const thisMonth = today.slice(0, 7);
  const payments = await listPayments(c.id);
  const months = new Set([...recentMonths(thisMonth, 6), ...payments.map((p) => p.month)]);
  const list = [...months].sort().reverse();
  const out = await Promise.all(
    list.map(async (m) => {
      const d = await monthDue(c, m, thisMonth, payments);
      return summarizeMonth(m, d.due, d.tokens, payments);
    }),
  );
  return { type: c.billing_type, rate: c.billing_rate, thisMonth, months: out, payments, totalPaid: Math.round(payments.reduce((s, p) => s + Number(p.amount_paid), 0) * 100) / 100 };
}
