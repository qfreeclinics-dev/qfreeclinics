"use client";
import { api, usePoll } from "./client";
import { useApp } from "./AppProvider";
import { Card } from "./ui";

/** Super admin: clinics that asked for a demo. Call or WhatsApp them, then mark it done. */
export default function DemoRequests() {
  const { t } = useApp();
  const { data, reload } = usePoll<{ requests: { id: number; mobile: string; created_at: string }[] }>("/api/admin/demo-requests", 60000);
  const list = data?.requests ?? [];
  if (!list.length) return null;
  async function done(id: number) {
    await api("/api/admin/demo-requests", "POST", { id });
    reload();
  }
  return (
    <Card tone="info" title={t("demoRequests", { n: list.length })}>
      <ul className="list">
        {list.map((r) => (
          <li className="item" key={r.id}>
            <div className="who">
              <b>{r.mobile}</b>
              <small>{new Date(r.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small>
            </div>
            <a className="round" href={`tel:${r.mobile}`} aria-label={t("callClinic")} title={t("callClinic")}>📞</a>
            <a className="btn sm wa" href={`https://wa.me/91${r.mobile}`} target="_blank" rel="noreferrer">WhatsApp</a>
            <button className="btn sm ghost" onClick={() => done(r.id)}>{t("done")}</button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
