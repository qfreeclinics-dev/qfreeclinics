"use client";
import { dmy } from "@/lib/time";
import { useCallback, useEffect, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, useErr } from "./ui";
import { ask } from "./ask";
import type { MonthSummary, PaymentRow } from "@/lib/billing";

export interface Report {
  type: "standard" | "per_token" | null;
  rate: number | null;
  thisMonth: string;
  months: MonthSummary[];
  payments: PaymentRow[];
  totalPaid: number;
}

export const rupees = (n: number | string): string => "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthLabel = (m: string): string => `${MON[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

/** Loads a billing report from the given url (the owner's or the super admin's). */
export function useReport(url: string) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await api<Report>(url);
    if (r.ok) setReport(r.data);
    else setError(r.error ?? "ERROR");
  }, [url]);
  useEffect(() => { void load(); }, [load]);
  return { report, error, load };
}

export function PlanLine({ r }: { r: Report }) {
  const { t } = useApp();
  if (!r.type || r.rate === null) return <p className="muted">{t("noBillingPlan")}</p>;
  return (
    <>
      <p><b>{t("bill_" + r.type)}</b>: {rupees(r.rate)} {r.type === "standard" ? t("perMonth") : t("perToken")}</p>
      <p className="hint">{t(r.type === "standard" ? "billStandardHint" : "billTokenHint")} {t("billPeriodHint")}</p>
    </>
  );
}

/** Months with what was due and paid, then every payment. The super admin can also remove a payment. */
export default function BillingView({ r, onDelete }: { r: Report; onDelete?: (id: number) => void }) {
  const { t } = useApp();
  return (
    <>
      <Card title={t("billMonths")}>
        {r.months.length === 0 && <p className="muted">{t("noPayments")}</p>}
        {r.months.map((m) => (
          <div key={m.month} className="row">
            <div>
              <b>{monthLabel(m.month)}</b> <span className={"sbadge bm_" + m.status}>{t("bm_" + m.status)}</span>
              <div className="mu">
                {r.type === "per_token" && <>{t("tokensBilled", { n: m.tokens })} · </>}
                {t("billDue")} {rupees(m.due)}
                {m.discount > 0 && <> · {t("billDiscount")} {rupees(m.discount)}</>} · {t("billPaid")} {rupees(m.paid)}
              </div>
            </div>
            {m.balance > 0 && <b className="bal">{rupees(m.balance)}</b>}
          </div>
        ))}
      </Card>
      <Card title={`${t("billPayments")} (${rupees(r.totalPaid)})`}>
        {r.payments.length === 0 && <p className="muted">{t("noPayments")}</p>}
        {r.payments.map((p) => (
          <div key={p.id} className="row">
            <div>
              <b>{rupees(p.amount_paid)}</b> · {monthLabel(p.month)}
              <div className="mu">{dmy(p.paid_on)} · {t("mode_" + p.mode)}{p.reference ? ` · ${p.reference}` : ""}</div>
              <div className="mu">{t("bill_" + p.billing_type)} {rupees(p.rate)}{p.billing_type === "per_token" ? ` × ${p.tokens_counted}` : ""} = {rupees(p.amount_due)}{Number(p.discount) > 0 ? ` · ${t("billDiscount")} ${rupees(p.discount)}` : ""}</div>
              {p.note && <div className="mu">{p.note}</div>}
            </div>
            {onDelete && <button className="btn sm ghost" onClick={async () => (await ask(t("confirmDelPayment"), { yes: t("askRemove"), danger: true })) && onDelete(p.id)}>✕</button>}
          </div>
        ))}
      </Card>
    </>
  );
}

/** The owner's read only view, shown at the bottom of Settings. */
export function OwnerBilling({ clinicId }: { clinicId: number | string }) {
  const { t } = useApp();
  const err = useErr();
  const { report, error } = useReport(`/api/clinic/${clinicId}/billing`);
  if (error) return <Msg text={err(error)} />;
  if (!report) return null;
  return (
    <>
      <Card title={"💳 " + t("subscription")}><PlanLine r={report} /></Card>
      <BillingView r={report} />
    </>
  );
}
