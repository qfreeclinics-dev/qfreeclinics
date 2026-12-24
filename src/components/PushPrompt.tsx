"use client";
import { useEffect, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card } from "./ui";
import { enablePush, pushActive, pushSupported, type PushResult } from "./pushClient";

/** "Get alerts on this phone" for a logged-in patient. Renders nothing when it is not useful. */
export default function PushPrompt() {
  const { t } = useApp();
  const [show, setShow] = useState(false);
  const [res, setRes] = useState<PushResult | null>(null);

  useEffect(() => {
    void (async () => {
      const me = await api<{ mobile: string | null }>("/api/me");
      const key = await api<{ key: string | null }>("/api/push/key");
      if (me.ok && me.data.mobile && key.data.key && pushSupported() && !(await pushActive())) setShow(true);
    })();
  }, []);

  if (!show) return null;
  return (
    <Card tone="info">
      <p>{t("pushAsk")}</p>
      <button className="btn full" onClick={async () => { const r = await enablePush(); setRes(r); if (r === "ok") setShow(false); }}>
        {t("pushEnable")}
      </button>
      {res && res !== "ok" && <p className="err">{t("push_" + res)}</p>}
    </Card>
  );
}
