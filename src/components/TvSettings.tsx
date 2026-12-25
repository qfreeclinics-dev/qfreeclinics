"use client";
import { useEffect, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, useErr } from "./ui";
import { REFRESH_CHOICES } from "@/lib/refresh";
import type { TvConfig } from "@/lib/tv";

/** Super admin: the waiting-room TV of one clinic. */
export default function TvSettings({ clinicId, slug }: { clinicId: number; slug: string }) {
  const { t } = useApp();
  const err = useErr();
  const [tv, setTv] = useState<TvConfig | null>(null);
  const [savedOn, setSavedOn] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    void api<TvConfig>(`/api/admin/clinics/${clinicId}/tv`).then((r) => {
      if (!r.ok) return;
      setTv(r.data);
      setSavedOn(r.data.on);
    });
  }, [clinicId]);
  if (!tv) return null;

  const change = (next: TvConfig) => { setMsg(null); setOk(null); setTv(next); };

  async function save() {
    setMsg(null); setOk(null);
    const r = await api<TvConfig>(`/api/admin/clinics/${clinicId}/tv`, "POST", tv);
    if (!r.ok) return setMsg(err(r.error));
    setTv(r.data);
    setSavedOn(r.data.on);
    setOk(t("refreshSaved"));
  }

  return (
    <Card title={t("tvTitle")}>
      <label className="check"><input type="checkbox" checked={tv.on} onChange={(e) => change({ ...tv, on: e.target.checked })} /> {t("tvToggle")}</label>
      <p className="hint">{t("tvHelp")}</p>
      {tv.on && (
        <label>
          {t("tvEvery")}
          <select value={tv.sec} onChange={(e) => change({ ...tv, sec: Number(e.target.value) })}>
            {REFRESH_CHOICES.map((s) => <option key={s} value={s}>{t("seconds", { n: s })}</option>)}
          </select>
        </label>
      )}
      <Msg text={msg} />
      <Msg text={ok} ok />
      <button className="btn full" onClick={save}>{t("save")}</button>
      {savedOn && <a className="btn full ghost" href={`/display/${slug}`} target="_blank" rel="noreferrer">{t("tvOpen")}</a>}
    </Card>
  );
}
