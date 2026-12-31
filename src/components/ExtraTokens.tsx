"use client";
import { useState, type FormEvent } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Msg, useErr } from "./ui";

/** Adds more tokens to today that patients can book: only how many. */
export default function ExtraTokens({ clinicId, doctorId, left, consult, onDone }: { clinicId: string; doctorId: number; left: number | null; consult: number; onDone: (added?: string) => void }) {
  const { t } = useApp();
  const err = useErr();
  const [count, setCount] = useState(5);
  // no times to choose: the new tokens follow the last session, at the usual minutes per patient
  const minutes = Math.min(60, Math.max(3, consult));
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState<Record<string, string>>({});
  // the same limits the server checks
  const valid = count >= 1 && count <= 30;
  const [msg, setMsg] = useState<string | null>(null);
  // tap a number, or type another one in the small box
  const pick = (label: string, options: number[], value: number, set: (n: number) => void) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="picks">
        {options.map((n) => <button key={n} type="button" aria-pressed={value === n} onClick={() => set(n)}>{n}</button>)}
        <input className={value && !options.includes(value) ? "on" : ""} inputMode="numeric" aria-label={label + ": " + t("otherValue")} placeholder={t("otherValue")}
          value={value && !options.includes(value) ? value : typed[label] ?? ""}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 2); setTyped({ ...typed, [label]: v }); set(Number(v)); }}
          onBlur={() => setTyped({})} />
      </div>
    </fieldset>
  );

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ from?: string }>(`/api/clinic/${clinicId}/extra`, "POST", { doctorId, count, minutes });
    setBusy(false);
    // an error stays here in the sheet; success goes back to the page
    setMsg(r.ok ? null : err(r.error));
    onDone(r.ok ? t("moreAdded", { n: count, time: r.data.from ?? "" }) : undefined);
  }

  return (
    <form className="morebox" onSubmit={add}>
      {left !== null && left <= 5 && <p className="hint">{t("moreLeft", { n: left })}</p>}
      {pick(t("moreCount"), [3, 5, 10, 15], count, setCount)}
      <Msg text={msg} />
      <button className="btn full" disabled={busy || !valid}>{t("moreAddN", { n: count || "" })}</button>
    </form>
  );
}
