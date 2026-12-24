"use client";
import DateInput from "./DateInput";
import { useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, useErr } from "./ui";
import BillingView, { PlanLine, monthLabel, rupees, useReport } from "./BillingView";
import { PAY_MODES, amountDue, recentMonths, type BillingType } from "@/lib/billing";

/** Super admin: set the plan (standard monthly or per token), record payments, remove a wrong one. */
export default function BillingAdmin({ clinicId, today }: { clinicId: number; today: string }) {
  const { t } = useApp();
  const err = useErr();
  const { report, load } = useReport(`/api/admin/clinics/${clinicId}/billing`);
  const [type, setType] = useState<BillingType | "">("");
  const [rate, setRate] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [f, setF] = useState({ month: today.slice(0, 7), discount: "", paid: "", mode: "upi", reference: "", note: "", paid_on: today });
  const [seeded, setSeeded] = useState(false);

  if (!report) return null;
  if (!seeded) {
    setSeeded(true);
    setType(report.type ?? "");
    setRate(report.rate !== null ? String(report.rate) : "");
  }
  const months = [...recentMonths(report.thisMonth, 12)];
  const sel = report.months.find((m) => m.month === f.month);
  const due = sel ? sel.due : amountDue(report.type, report.rate, 0);
  const balance = sel ? sel.balance : due;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function savePlan() {
    setMsg(null); setOk(null);
    const r = await api(`/api/admin/clinics/${clinicId}/billing`, "POST", { kind: "plan", billingType: type || null, billingRate: type ? rate : null });
    if (!r.ok) return setMsg(err(r.error));
    setOk(t("saved"));
    void load();
  }

  async function pay() {
    setMsg(null); setOk(null);
    const r = await api<{ field?: string }>(`/api/admin/clinics/${clinicId}/billing`, "POST", { kind: "payment", month: f.month, discount: f.discount, amount_paid: f.paid, mode: f.mode, reference: f.reference, note: f.note, paid_on: f.paid_on });
    if (!r.ok) return setMsg((err(r.error) ?? "") + (r.data.field ? ` (${t("f_" + r.data.field)})` : ""));
    setOk(t("paymentSaved"));
    setF({ ...f, discount: "", paid: "", reference: "", note: "" });
    void load();
  }

  async function remove(id: number) {
    const r = await api(`/api/admin/clinics/${clinicId}/billing`, "DELETE", { id });
    if (!r.ok) setMsg(err(r.error));
    void load();
  }

  return (
    <>
      <Card title={"💳 " + t("subscription")}>
        <PlanLine r={report} />
        <div className="seg3">
          {(["standard", "per_token"] as const).map((x) => <button key={x} type="button" className="st" aria-pressed={type === x} onClick={() => setType(x)}>{t("bill_" + x)}</button>)}
        </div>
        {type && (
          <label>{type === "standard" ? t("amountPerMonth") : t("amountPerToken")}
            <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={type === "standard" ? "1500" : "2"} />
          </label>
        )}
        <button className="btn full" disabled={Boolean(type) && !rate.trim()} onClick={savePlan}>{t("save")}</button>
        {report.type && <button className="btn ghost full" onClick={() => { setType(""); setRate(""); }}>{t("clearPlan")}</button>}
      </Card>

      <Msg text={msg} />
      <Msg text={ok} ok />

      {report.type && (
        <Card title={t("recordPayment")}>
          <label>{t("billMonth")}
            <select value={f.month} onChange={set("month")}>
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
          </label>
          <p className="hint">{report.type === "per_token" && sel ? t("tokensBilled", { n: sel.tokens }) + " · " : ""}{t("billDue")} <b>{rupees(due)}</b> · {t("balance")} <b>{rupees(balance)}</b></p>
          <div className="two">
            <label>{t("billDiscount")}<input inputMode="decimal" value={f.discount} onChange={set("discount")} placeholder="0" /></label>
            <label>{t("amountPaid")}<input inputMode="decimal" value={f.paid} onChange={set("paid")} /></label>
          </div>
          <div className="chips">
            <button type="button" className="btn sm ghost" onClick={() => setF({ ...f, paid: String(Math.max(0, Math.round((balance - Number(f.discount || 0)) * 100) / 100)) })}>{t("fillBalance")}</button>
          </div>
          <div className="two">
            <label>{t("payMode")}
              <select value={f.mode} onChange={set("mode")}>{PAY_MODES.map((m) => <option key={m} value={m}>{t("mode_" + m)}</option>)}</select>
            </label>
            <label>{t("paidOn")}<DateInput value={f.paid_on} max={today} onChange={set("paid_on")} /></label>
          </div>
          <label>{t("payRef")}<input value={f.reference} onChange={set("reference")} maxLength={60} /></label>
          <label>{t("payNote")}<input value={f.note} onChange={set("note")} maxLength={200} /></label>
          <button className="btn full" disabled={!f.paid.trim() && !f.discount.trim()} onClick={pay}>{t("savePayment")}</button>
        </Card>
      )}
      <BillingView r={report} onDelete={remove} />
    </>
  );
}
