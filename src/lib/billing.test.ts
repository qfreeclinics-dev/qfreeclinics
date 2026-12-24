import test from "node:test";
import assert from "node:assert/strict";
import { amountDue, billableTokens, checkPayment, checkPlan, monthBounds, recentMonths, summarizeMonth, type PaymentRow } from "./billing.ts";

const pay = (o: Partial<PaymentRow>): PaymentRow => ({ id: 1, clinic_id: 1, month: "2026-12", billing_type: "standard", rate: 1000, tokens_counted: 0, amount_due: 1000, discount: 0, amount_paid: 0, mode: "upi", reference: null, note: null, paid_on: "2026-12-20", created_by: null, created_at: "", ...o });

test("month bounds: 1st to the 1st of next month, also over a year end", () => {
  assert.deepEqual(monthBounds("2026-02"), { from: "2026-02-01", to: "2026-03-01" });
  assert.deepEqual(monthBounds("2026-12"), { from: "2026-12-01", to: "2027-01-01" });
});

test("recent months go back over the year end", () => {
  assert.deepEqual(recentMonths("2027-02", 4), ["2027-02", "2027-01", "2026-12", "2026-11"]);
});

test("skipped and cancelled tokens are not billed", () => {
  const counts = [{ status: "done", n: 90 }, { status: "waiting", n: 2 }, { status: "serving", n: 1 }, { status: "skipped", n: 7 }, { status: "cancelled", n: 5 }];
  assert.equal(billableTokens(counts), 93);
});

test("due: standard is the fixed amount, per token is rate x tokens, no plan is zero", () => {
  assert.equal(amountDue("standard", 1500, 400), 1500);
  assert.equal(amountDue("per_token", 2.5, 93), 232.5);
  assert.equal(amountDue("per_token", 0.1, 3), 0.3);
  assert.equal(amountDue(null, null, 50), 0);
});

test("month summary: part payment, discount, fully paid, unpaid", () => {
  assert.equal(summarizeMonth("2026-12", 1000, 0, []).status, "unpaid");
  const part = summarizeMonth("2026-12", 1000, 0, [pay({ amount_paid: 400 })]);
  assert.deepEqual([part.paid, part.balance, part.status], [400, 600, "part"]);
  const done = summarizeMonth("2026-12", 1000, 0, [pay({ amount_paid: 800, discount: 200 })]);
  assert.deepEqual([done.balance, done.status], [0, "paid"]);
  assert.equal(summarizeMonth("2026-12", 1000, 0, [pay({ month: "2026-11", amount_paid: 1000 })]).status, "unpaid");
  assert.equal(summarizeMonth("2026-12", 0, 0, []).status, "nodue");
});

test("payment form checks", () => {
  const ok = { month: "2026-12", discount: "100", amount_paid: 900, mode: "upi", reference: " UPI123 ", paid_on: "2026-12-23" };
  const r = checkPayment(ok, 1000);
  assert.ok("value" in r && r.value.discount === 100 && r.value.reference === "UPI123");
  assert.deepEqual(checkPayment({ ...ok, discount: 1500 }, 1000), { error: "DISCOUNT_TOO_BIG", field: "discount" });
  assert.deepEqual(checkPayment({ ...ok, amount_paid: -1 }, 1000), { error: "INVALID_INPUT", field: "amount_paid" });
  assert.deepEqual(checkPayment({ ...ok, amount_paid: 0, discount: 0 }, 1000), { error: "INVALID_INPUT", field: "amount_paid" });
  assert.deepEqual(checkPayment({ ...ok, mode: "gold" }, 1000), { error: "INVALID_INPUT", field: "mode" });
  assert.deepEqual(checkPayment({ ...ok, month: "2026-13" }, 1000), { error: "INVALID_INPUT", field: "month" });
  assert.deepEqual(checkPayment({ ...ok, paid_on: "yesterday" }, 1000), { error: "INVALID_INPUT", field: "paid_on" });
  assert.ok("value" in checkPayment({ ...ok, discount: 1000, amount_paid: 0 }, 1000)); // fully discounted
});

test("plan form", () => {
  assert.deepEqual(checkPlan({ billingType: "standard", billingRate: "1500" }), { type: "standard", rate: 1500 });
  assert.deepEqual(checkPlan({ billingType: "per_token", billingRate: 2 }), { type: "per_token", rate: 2 });
  assert.deepEqual(checkPlan({ billingType: null }), { type: null, rate: null });
  assert.equal(checkPlan({ billingType: "weekly", billingRate: 5 }), null);
  assert.equal(checkPlan({ billingType: "standard", billingRate: -5 }), null);
  assert.equal(checkPlan({ billingType: "standard" }), null);
});
