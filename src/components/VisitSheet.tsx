"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, dayLabel } from "./client";
import { useApp } from "./AppProvider";
import { Msg, Notice } from "./ui";
import { VISIT_REASONS, WHEN, dueAfter, type When } from "@/lib/nextVisit";
import { addDays, todayIST } from "@/lib/time";

export interface VisitValues { doctorId: number; name: string; dueOn: string; reason: string }

/** The "Next visit" sheet, used by the desk (the patient is known) and by a patient (who types the name). */
export default function VisitSheet({ title, doctors, doctorId, askName, name = "", save, onSave, onClose }: {
  title: string; doctors: { id: number; name: string }[]; doctorId?: number; askName?: boolean; name?: string; save: string;
  onSave: (v: VisitValues) => Promise<string | null>; onClose: () => void;
}) {
  const { t } = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  const today = todayIST();
  const [doc, setDoc] = useState(doctorId ? String(doctorId) : "");
  const [who, setWho] = useState(name);
  const [when, setWhen] = useState<When | "date">(askName ? "date" : "1w");
  const [date, setDate] = useState("");
  const [reason, setReason] = useState(VISIT_REASONS[0]);
  const [other, setOther] = useState<string | null>(null); // typed reason; null = a button is chosen
  const [state, setState] = useState("ok");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const due = when === "date" ? date : dueAfter(today, when);

  useEffect(() => { dialog.current?.showModal(); }, []);
  // a warning while picking: the doctor may not be there that day
  useEffect(() => {
    setState("ok");
    if (!doc || !due) return;
    let stop = false;
    void api<{ state: string }>(`/api/public/doctor/${doc}/day?day=${due}`).then((r) => !stop && r.ok && setState(r.data.state));
    return () => { stop = true; };
  }, [doc, due]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const error = await onSave({ doctorId: Number(doc), name: who, dueOn: due, reason: other ?? reason });
    setBusy(false);
    if (error) setMsg(error);
  }

  const chip = (label: string, on: boolean, pick: () => void) => <button key={label} type="button" className="tab" aria-selected={on} onClick={pick}>{label}</button>;
  return (
    <dialog ref={dialog} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <form className="sheet-in" onSubmit={submit}>
        <div className="sheet-head">
          <b>{title}</b>
          <button type="button" className="x" aria-label={t("close")} onClick={() => dialog.current?.close()}>✕</button>
        </div>
        {askName && <label>{t("patientName")}<input value={who} onChange={(e) => setWho(e.target.value)} minLength={2} maxLength={40} required /></label>}
        <label>{t("nvDoctor")}
          <select value={doc} onChange={(e) => setDoc(e.target.value)} required>
            <option value="">{t("nvChooseDoctor")}</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <p className="nv-lab">{t("nvWhen")}</p>
        <div className="nv-chips">
          {WHEN.map((w) => chip(t("nv_" + w), when === w, () => setWhen(w)))}
          {chip("📅 " + t("nvDate"), when === "date", () => setWhen("date"))}
        </div>
        {when === "date" ? <input type="date" aria-label={t("nvDate")} value={date} min={addDays(today, 1)} max={addDays(today, 365)} onChange={(e) => setDate(e.target.value)} required /> : <p className="hint">{dayLabel(due)}</p>}
        {state !== "ok" && <Notice icon="⚠️" title={t("nvWarn_" + state)} />}
        <p className="nv-lab">{t("nvReason")}</p>
        <div className="nv-chips">
          {VISIT_REASONS.map((r) => chip(r, other === null && reason === r, () => { setReason(r); setOther(null); }))}
          {chip(t("nvOther"), other !== null, () => setOther(other ?? ""))}
        </div>
        {other !== null && <input aria-label={t("nvReason")} value={other} onChange={(e) => setOther(e.target.value)} maxLength={40} required />}
        <Msg text={msg} />
        <button className="btn full big" disabled={busy}>{save}</button>
      </form>
    </dialog>
  );
}
