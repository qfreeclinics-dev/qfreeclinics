"use client";
import { useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { ask } from "./ask";
import { Card, Msg, useErr } from "./ui";

/** Emergency stop for one doctor: cancels everybody still waiting today and tells them why. */
export default function FinishDay({ clinicId, doctorId, doctor, waiting, onDone }: { clinicId: string; doctorId: number; doctor: string; waiting: number; onDone: () => void }) {
  const { t } = useApp();
  const err = useErr();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function finish() {
    if (!(await ask(t("confirmFinishDay", { doctor, n: waiting }), { yes: t("finishDay"), danger: true }))) return;
    setBusy(true);
    setMsg(null);
    const r = await api<{ cancelled: number }>(`/api/clinic/${clinicId}/finish`, "POST", { doctorId, reason });
    setBusy(false);
    if (!r.ok) return setMsg(err(r.error));
    setOpen(false);
    setReason("");
    setOk(t("finishDone", { n: r.data.cancelled }));
    onDone();
  }

  return (
    <Card>
      <Msg text={ok} ok />
      {!open ? (
        <button type="button" className="action danger" onClick={() => { setOpen(true); setOk(null); }}>
          <i aria-hidden="true">⏹</i>
          <span><b>{t("finishDay")}</b><small>{t("finishSub")}</small></span>
          <em aria-hidden="true">›</em>
        </button>
      ) : (
        <>
          <p className="hint">{t("finishHint")}</p>
          <div className="choices">
            {["finishR1", "finishR2", "finishR3"].map((k) => (
              <button key={k} type="button" className="tab" aria-selected={reason === t(k)} onClick={() => setReason(t(k))}>{t(k)}</button>
            ))}
          </div>
          <label>{t("finishReason")}<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} /></label>
          <Msg text={msg} />
          <div className="two">
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>{t("finishBack")}</button>
            <button type="button" className="btn" disabled={busy || reason.trim().length < 3} onClick={finish}>{t("finishDay")}</button>
          </div>
        </>
      )}
    </Card>
  );
}
