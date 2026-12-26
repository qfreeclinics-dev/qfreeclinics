"use client";
import { useState, type FormEvent } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Msg, useErr } from "./ui";

/** Opens more times today that patients can book: how many, and the gap between them. */
export default function ExtraTokens({ clinicId, doctorId, left, consult, onDone }: { clinicId: string; doctorId: number; left: number | null; consult: number; onDone: () => void }) {
  const { t } = useApp();
  const err = useErr();
  const [count, setCount] = useState("5");
  const [minutes, setMinutes] = useState(String(consult));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string | null; ok: boolean }>({ text: null, ok: false });
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 2);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ from?: string }>(`/api/clinic/${clinicId}/extra`, "POST", { doctorId, count: Number(count), minutes: Number(minutes) });
    setBusy(false);
    setMsg(r.ok ? { text: t("moreAdded", { n: count, time: r.data.from ?? "" }), ok: true } : { text: err(r.error), ok: false });
    onDone();
  }

  return (
    <form onSubmit={add}>
      {left !== null && left <= 5 && <p className="hint">{t("moreLeft", { n: left })}</p>}
      <div className="two">
        <label>{t("moreCount")}<input required inputMode="numeric" value={count} onChange={(e) => setCount(digits(e.target.value))} /></label>
        <label>{t("moreGap")}<input required inputMode="numeric" value={minutes} onChange={(e) => setMinutes(digits(e.target.value))} /></label>
      </div>
      <Msg text={msg.text} ok={msg.ok} />
      <button className="btn full" disabled={busy}>{t("moreAdd")}</button>
    </form>
  );
}
