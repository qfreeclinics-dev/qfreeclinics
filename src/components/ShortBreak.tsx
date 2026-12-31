"use client";
import { to12 } from "@/lib/time12";
import { useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Msg, useErr } from "./ui";
import { breakActive, breakMinutesLeft } from "@/lib/brk";
import { istParts } from "@/lib/slots";
import type { DoctorRow } from "@/lib/types";

const nowPlus = (min: number) => istParts(new Date(Date.now() + min * 60000).toISOString()).time;

/**
 * A short break today: an important call or an emergency patient. Pick from and to (from empty = now) and an optional reason.
 * The next 3 patients are told and every wait estimate grows by the break.
 */
export default function ShortBreak({ clinicId, doctor, onChange }: { clinicId: string; doctor: DoctorRow; onChange: () => void }) {
  const { t } = useApp();
  const err = useErr();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const now = Date.now();
  const left = breakMinutesLeft(doctor, now);
  const running = breakActive(doctor, now);

  async function start() {
    setBusy(true); setMsg(null); setOkMsg(null);
    const r = await api(`/api/clinic/${clinicId}/break`, "POST", { doctor: doctor.id, from, to, reason });
    setBusy(false);
    if (!r.ok) return setMsg(err(r.error));
    setOkMsg(t("breakStarted"));
    setOpen(false);
    setTo(""); setFrom(""); setReason("");
    onChange();
  }

  async function end() {
    setBusy(true); setMsg(null); setOkMsg(null);
    const r = await api(`/api/clinic/${clinicId}/break`, "DELETE", { doctor: doctor.id });
    setBusy(false);
    if (!r.ok) return setMsg(err(r.error));
    setOkMsg(t("breakEnded"));
    onChange();
  }

  return (
    <div className="extra">
      {left > 0 && doctor.break_from && doctor.break_until ? (
        <>
          <p><b>{running ? t("breakRunning") : t("breakPlanned")}</b>: {to12(istParts(doctor.break_from).time)} – {to12(istParts(doctor.break_until).time)} ({t("nMin", { n: left })})</p>
          {doctor.break_reason && <p className="hint">{doctor.break_reason}</p>}
          <button className="btn ghost full" disabled={busy} onClick={end}>{running ? t("endBreakNow") : t("cancelBreak")}</button>
        </>
      ) : !open ? (
        <button type="button" className="action" onClick={() => { setOpen(true); setOkMsg(null); }}>
          <i aria-hidden="true">☕</i>
          <span><b>{t("shortBreak")}</b><small>{t("shortBreakSub")}</small></span>
          <em aria-hidden="true">›</em>
        </button>
      ) : (
        <>
          <p className="hint">{t("shortBreakHint")}</p>
          <div className="two">
            <label>{t("breakFrom")}<input type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>{t("breakTo")}<input required type="time" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
          <div className="chips">
            {[10, 20, 30].map((m) => <button key={m} type="button" className="btn sm ghost" onClick={() => { setFrom(""); setTo(nowPlus(m)); }}>{t("breakQuick", { n: m })}</button>)}
          </div>
          <label>{t("breakReason")}<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={80} placeholder={t("breakReasonEx")} /></label>
          <button className="btn full" data-check disabled={busy} onClick={start}>{t("startBreak")}</button>
          <button type="button" className="btn sm ghost full" onClick={() => setOpen(false)}>{t("finishBack")}</button>
        </>
      )}
      <Msg text={msg} />
      <Msg text={okMsg} ok />
    </div>
  );
}
