"use client";
import DateInput from "./DateInput";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, dayLabel } from "./client";
import type { RangeKind } from "@/lib/stats";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr, Skeleton } from "./ui";
import type { Stats as StatsData } from "@/lib/stats";

/** Owner's numbers: tokens, patients seen, lost, average minutes, how patients booked, per day and per doctor. */
export default function Stats({ id }: { id: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [range, setRange] = useState<RangeKind>("today");
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(today.slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  // the dates are sent only when "Show" is pressed, not while they are being picked
  const [custom, setCustom] = useState("");
  const [s, setS] = useState<StatsData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (range === "custom" && !custom) return;
    let old = false; // a slower, earlier answer must not replace a newer one
    void (async () => {
      setS(null);
      setMsg(null);
      const r = await api<StatsData>(`/api/clinic/${id}/stats?range=${range}${range === "custom" ? custom : ""}`);
      if (old) return;
      if (r.error === "LOGIN_REQUIRED") return router.replace(`/login?next=/clinic/${id}/stats`);
      if (!r.ok) return setMsg(err(r.error));
      setS(r.data);
    })();
    return () => { old = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, range, custom]);

  const back = `/clinic/${id}`;
  const perDay = s?.perDay.filter((d) => d.total > 0) ?? [];
  const max = Math.max(1, ...perDay.map((d) => d.total));
  const src: [string, number][] = !s ? [] : [
    [t("st_online"), s.bySource.online],
    [t("st_guest"), s.bySource.guest],
    [t("st_nurse"), s.bySource.nurse],
    [t("st_walkin"), s.bySource.walkin],
  ];
  return (
    <Page title={t("st_title")} tabs={id} back={back}>
      <div className="tabs fit">
        {(["today", "month", "prev", "custom"] as RangeKind[]).map((k) => (
          <button key={k} className="tab" aria-selected={range === k} onClick={() => { setRange(k); setCustom(""); setS(null); setMsg(null); }}>{t("st_r_" + k)}</button>
        ))}
      </div>
      {range === "custom" && (
        <Card>
          <div className="two">
            <label>{t("fromDate")}<DateInput value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>{t("toDate")}<DateInput value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
          <button className="btn full" disabled={!from || !to || from > to} onClick={() => setCustom(`&from=${from}&to=${to}`)}>{t("st_show")}</button>
        </Card>
      )}
      <Msg text={msg} />
      {s && <p className="hint">{s.from === s.to ? dayLabel(s.from) : `${dayLabel(s.from)} – ${dayLabel(s.to)}`}</p>}
      {!s ? (!msg && (range !== "custom" || custom) ? <Skeleton kind="stats" /> : null) : s.total === 0 ? <Card><p className="muted">{t("st_none")}</p></Card> : (
        <>
          <div className="kpis">
            <div className="kpi"><b>{s.total}</b><span>{t("st_total")}</span></div>
            <div className="kpi"><b>{s.done}</b><span>{t("st_done")}</span></div>
            <div className="kpi"><b>{s.cancelled + s.skipped}</b><span>{t("st_lost")} ({s.lostPercent}%)</span></div>
            <div className="kpi"><b>{s.avgConsultMinutes ?? "-"}</b><span>{t("st_consult")}</span></div>
          </div>
          <Card title={t("st_src")}>
            {src.map(([label, n]) => (
              <div className="bar2" key={label}><span>{label}</span><i style={{ width: `${(n / Math.max(1, s.total)) * 100}%` }} /><b>{n}</b></div>
            ))}
          </Card>
          {s.from !== s.to && <Card title={t("st_perday")}>
            {perDay.map((d) => (
              <div className="bar2" key={d.day}><span>{dayLabel(d.day)}</span><i style={{ width: `${(d.total / max) * 100}%` }} /><b>{d.done}/{d.total}</b></div>
            ))}
          </Card>}
          <Card title={t("st_perdoc")}>
            {s.perDoctor.map((d) => (
              <div className="row2" key={d.doctorId}><b>{d.name}</b><span>{d.done}/{d.total} · {d.avgConsultMinutes ?? "-"} min</span></div>
            ))}
          </Card>
        </>
      )}
    </Page>
  );
}
