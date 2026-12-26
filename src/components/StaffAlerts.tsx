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
export default function StaffAlerts({ clinicId }: { clinicId: string | number }) {
  const { t } = useApp();
  const [phone, setPhone] = useState<boolean | null>(null); // null = not known yet, or nothing to show
  const [bookings, setBookings] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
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
    const p = await enablePush();
    if (p === "ok") setPhone(true);
    else setMsg(t("push_" + p));
  }

  async function turn(on: boolean) {
    setMsg(null);
    const r = await api(url, "POST", { on });
    if (r.ok) setBookings(on);
    else setMsg(t("push_error"));
  }

  if (phone === null) return null;
  return (
    <Card tone={phone ? undefined : "info"}>
      <p>🔔 {t(!phone ? "staffAlertsAsk" : bookings ? "staffAlertsOn" : "staffAlertsOff")}</p>
      {!phone ? (
        <button type="button" className="btn full" onClick={allow}>{t("pushEnable")}</button>
      ) : (
        <button type="button" className="btn sm ghost" onClick={() => turn(!bookings)}>{t(bookings ? "staffAlertsTurnOff" : "staffAlertsTurnOn")}</button>
      )}
      {msg && <p className="err">{msg}</p>}
    </Card>
  );
}
