"use client";
import { useEffect, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card } from "./ui";
import { enablePush, pushActive } from "./pushClient";

/**
 * Alerts of an owner, doctor or nurse. First the phone has to allow notifications (leave messages come through that),
 * then the "new booking" ones can be switched off and on. Renders nothing for the super admin.
 */
export default function StaffAlerts({ clinicId, onlyAsk, row }: { clinicId: string | number; onlyAsk?: boolean; row?: boolean }) {
  const { t } = useApp();
  const [phone, setPhone] = useState<boolean | null>(null); // null = not known yet, or nothing to show
  const [bookings, setBookings] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); // registering the phone takes a few seconds
  const url = `/api/clinic/${clinicId}/alerts`;

  useEffect(() => {
    void (async () => {
      const r = await api<{ applicable: boolean; on: boolean }>(url);
      if (!r.ok || !r.data.applicable) return;
      setBookings(r.data.on);
      setPhone(await pushActive());
    })();
  }, [url]);

  async function allow() {
    setMsg(null);
    setBusy(true);
    const p = await enablePush();
    setBusy(false);
    if (p === "ok") setPhone(true);
    else setMsg(t("push_" + p));
  }

  async function turn(on: boolean) {
    setMsg(null);
    const r = await api(url, "POST", { on });
    if (r.ok) setBookings(on);
    else setMsg(t("push_error"));
  }

  if (phone === null || (onlyAsk && phone)) return null;
  // inside the "More" sheet: one row like the other actions, with an on/off switch once the phone allows it
  if (row) {
    return (
      <>
        <button type="button" className="action" role={phone ? "switch" : undefined} aria-checked={phone ? bookings : undefined} disabled={busy} onClick={() => void (phone ? turn(!bookings) : allow())}>
          <i aria-hidden="true">🔔</i>
          <span><b>{t(phone ? "alertsBookings" : "pushEnable")}</b><small>{t(busy ? "pushWait" : phone ? (bookings ? "alertsOnSub" : "alertsOffSub") : "alertsAskSub")}</small></span>
          {phone ? <u className={bookings ? "switch on" : "switch"} aria-hidden="true" /> : busy ? <i className="spin" aria-hidden="true" /> : <em aria-hidden="true">›</em>}
        </button>
        {msg && <p className="err">{msg}</p>}
      </>
    );
  }

  return (
    <Card tone={phone ? undefined : "info"}>
      <p>🔔 {t(!phone ? "staffAlertsAsk" : bookings ? "staffAlertsOn" : "staffAlertsOff")}</p>
      {!phone ? (
        <button type="button" className="btn full" onClick={allow} disabled={busy}>{busy && <i className="spin" aria-hidden="true" />}{t(busy ? "pushWait" : "pushEnable")}</button>
      ) : (
        <button type="button" className="btn sm ghost" onClick={() => turn(!bookings)}>{t(bookings ? "staffAlertsTurnOff" : "staffAlertsTurnOn")}</button>
      )}
      {msg && <p className="err">{msg}</p>}
    </Card>
  );
}
