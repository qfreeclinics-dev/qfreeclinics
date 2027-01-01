"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { ask } from "./ask";
import { Card, Msg, Skeleton, useErr } from "./ui";

interface Switches { clinic: boolean; doctors: { id: number; name: string; on: boolean }[] }

/** Owner settings: stop and restart online booking, for the whole clinic or (with more than one doctor) per doctor. */
export default function OnlineSwitch({ clinicId }: { clinicId: string }) {
  const { t } = useApp();
  const err = useErr();
  const [data, setData] = useState<Switches | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const url = `/api/clinic/${clinicId}/online`;

  const load = useCallback(async () => {
    const r = await api<Switches>(url);
    if (r.ok) setData(r.data);
  }, [url]);
  useEffect(() => { void load(); }, [load]);

  async function turn(doctorId: number | null, name: string, on: boolean) {
    if (!on && !(await ask(t("confirmOnlineOff", { name }), { danger: true }))) return;
    setMsg(null);
    const r = await api(url, "POST", { doctorId, on });
    if (!r.ok) setMsg(err(r.error));
    await load();
  }

  const row = (key: string, doctorId: number | null, name: string, label: string, on: boolean, blocked = false) => (
    <button key={key} type="button" className="action" role="switch" aria-checked={on && !blocked} disabled={blocked} onClick={() => void turn(doctorId, name, !on)}>
      <i aria-hidden="true">{doctorId === null ? "🏥" : "🩺"}</i>
      <span><b>{label}</b><small>{t(on && !blocked ? "onlineOnSub" : "onlineOffSub")}</small></span>
      <u className={on && !blocked ? "switch on" : "switch"} aria-hidden="true" />
    </button>
  );

  return (
    <Card title={t("onlineBooking")}>
      <p className="hint">{t("onlineBookingHint")}</p>
      {!data ? <Skeleton kind="lines" rows={2} /> : (
        <div className="switchlist">
          {row("clinic", null, t("wholeClinic"), t("wholeClinic"), data.clinic)}
          {data.doctors.length > 1 && data.doctors.map((d) => row(String(d.id), d.id, d.name, d.name, d.on, !data.clinic))}
        </div>
      )}
      <Msg text={msg} />
    </Card>
  );
}
