"use client";
import { useEffect, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card } from "./ui";
import { enablePush, pushActive } from "./pushClient";

/** "New booking" alerts of a doctor or nurse: on or off. Renders nothing for the owner. */
export default function StaffAlerts({ clinicId }: { clinicId: string | number }) {
  const { t } = useApp();
  const [state, setState] = useState<"hidden" | "on" | "off">("hidden");
  const [msg, setMsg] = useState<string | null>(null);
  const url = `/api/clinic/${clinicId}/alerts`;

  useEffect(() => {
    void (async () => {
      const r = await api<{ applicable: boolean; on: boolean }>(url);
      // "on" also needs this phone to have allowed notifications
      if (r.ok && r.data.applicable) setState(r.data.on && (await pushActive()) ? "on" : "off");
    })();
  }, [url]);

  async function turn(on: boolean) {
    setMsg(null);
    if (on) {
      const p = await enablePush();
      if (p !== "ok") return setMsg(t("push_" + p));
    }
    const r = await api(url, "POST", { on });
    if (r.ok) setState(on ? "on" : "off");
    else setMsg(t("push_error"));
  }

  if (state === "hidden") return null;
  return (
    <Card tone={state === "off" ? "info" : undefined}>
      <p>🔔 {t(state === "on" ? "staffAlertsOn" : "staffAlertsAsk")}</p>
      <button type="button" className={state === "on" ? "btn sm ghost" : "btn full"} onClick={() => turn(state !== "on")}>
        {t(state === "on" ? "staffAlertsTurnOff" : "pushEnable")}
      </button>
      {msg && <p className="err">{msg}</p>}
    </Card>
  );
}
