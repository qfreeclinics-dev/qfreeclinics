"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr } from "./ui";
import type { Maintenance } from "@/lib/maintenance";

/** A stored time as the date-and-time box wants it, in Indian time. */
const toBox = (iso: string) => (iso ? new Date(Date.parse(iso) + 330 * 60000).toISOString().slice(0, 16) : "");

export default function MaintenanceSettings() {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [on, setOn] = useState(false);
  const [until, setUntil] = useState("");
  const [testers, setTesters] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string | null; ok: boolean }>({ text: null, ok: false });
  const [live, setLive] = useState(false);

  function show(m: Maintenance) {
    setOn(m.on);
    setUntil(toBox(m.until));
    setTesters(m.testers.join(", "));
    setLive(m.on && (!m.until || Date.now() < Date.parse(m.until)));
  }

  useEffect(() => {
    void api<Maintenance>("/api/admin/maintenance").then((r) => {
      if (r.ok) show(r.data);
      else if (r.error === "LOGIN_REQUIRED" || r.error === "FORBIDDEN") router.replace("/login?next=/admin/maintenance");
      else setMsg({ text: err(r.error), ok: false });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api<Maintenance>("/api/admin/maintenance", "POST", { on, until: until ? `${until}:00+05:30` : "", testers });
    setBusy(false);
    if (r.ok) show(r.data);
    setMsg(r.ok ? { text: t("saved"), ok: true } : { text: err(r.error), ok: false });
  }

  return (
    <Page title={t("maintAdmin")} back="/admin">
      <Card tone={live ? "warn" : undefined}>
        <form onSubmit={save}>
          <label className="check">
            <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
            <span>{t("maintOn")}<br /><small className="hint">{t("maintOnHint")}</small></span>
          </label>
          <label>{t("maintUntil")}<input type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
          <label>{t("maintTesters")}<input value={testers} onChange={(e) => setTesters(e.target.value)} placeholder="djfp7k, ejfdmz" autoCapitalize="none" /></label>
          <p className="hint">{t("maintTestersHint")}</p>
          <Msg text={msg.text} ok={msg.ok} />
          <button className="btn full" disabled={busy}>{t("save")}</button>
        </form>
      </Card>
    </Page>
  );
}
