"use client";
import { useEffect, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, useErr } from "./ui";
import { REFRESH_CHOICES, type RefreshTimes } from "@/lib/refresh";

const FIELDS = ["staff", "clinic", "token"] as const;

/** Super admin: how often the screens fetch news. Longer times cost less. */
export default function RefreshSettings() {
  const { t } = useApp();
  const err = useErr();
  const [times, setTimes] = useState<RefreshTimes | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void api<RefreshTimes>("/api/admin/refresh").then((r) => r.ok && setTimes(r.data));
  }, []);
  if (!times) return null;

  async function save() {
    setMsg(null);
    const r = await api<RefreshTimes>("/api/admin/refresh", "POST", times);
    if (r.ok) setTimes(r.data);
    setMsg(r.ok ? t("refreshSaved") : err(r.error));
  }

  return (
    <Card title={t("refreshTitle")}>
      <p>{t("refreshHelp")}</p>
      {FIELDS.map((f) => (
        <label key={f}>
          {t("refresh_" + f)}
          <select value={times[f]} onChange={(e) => { setMsg(null); setTimes({ ...times, [f]: Number(e.target.value) }); }}>
            {REFRESH_CHOICES.map((s) => <option key={s} value={s}>{t("seconds", { n: s })}</option>)}
          </select>
        </label>
      ))}
      <Msg text={msg} />
      <button className="btn full" onClick={save}>{t("refreshSave")}</button>
    </Card>
  );
}
