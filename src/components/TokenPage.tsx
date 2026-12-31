"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, dayLabel, usePoll } from "./client";
import { useApp } from "./AppProvider";
import { duration } from "@/lib/duration";
import { pollMs } from "@/lib/poll";
import { Card, Msg, Page, useErr, Skeleton, DayNote } from "./ui";
import { ask } from "./ask";
import PoweredBy from "./PoweredBy";
import PushPrompt from "./PushPrompt";
import { levelFor, MIN_LATER } from "@/lib/queue";
import type { TokenView } from "@/lib/types";

export default function TokenPage({ code }: { code: string }) {
  const { t } = useApp();
  const err = useErr();
  const [ms, setMs] = useState(8000);
  const { data, error, reload } = usePoll<TokenView>(`/api/public/token/${code}`, ms);
  useEffect(() => setMs(Math.max(pollMs(data), (data?.refreshSec ?? 0) * 1000)), [data]);
  const [msg, setMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [later, setLater] = useState(MIN_LATER);
  const [busy, setBusy] = useState(false);
  const [near, setNear] = useState<string | null>(null);
  const status = data?.status;
  const ahead = data && data.status === "waiting" && data.isToday ? data.ahead : null;

  // A banner shows when 5, 3 and 1 patients are ahead and when it is the patient's turn.
  useEffect(() => {
    if (status === "serving") return setNear(t("vibeNow"));
    if (levelFor(ahead) === null) return setNear(null);
    setNear(ahead !== null && ahead <= 1 ? t("vibeNext") : t("vibeNear", { n: ahead ?? 0 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, ahead]);

  const brk = data?.shortBreak ?? null; // the doctor's short break: a banner shows while it lasts

  useEffect(() => {
    if (data) setLater((n) => Math.min(Math.max(MIN_LATER, n), Math.max(MIN_LATER, data.behind)));
  }, [data?.behind]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <Page title={t("yourToken")}>{error ? <Card><Msg text={err(error)} /></Card> : <Skeleton kind="token" />}</Page>;

  async function cancel() {
    if (!(await ask(t("confirmCancelMine"), { yes: t("askCancelToken"), danger: true }))) return;
    const r = await api(`/api/public/token/${code}/cancel`, "POST");
    if (!r.ok) setMsg(err(r.error));
    reload();
  }

  async function postpone() {
    if (!(await ask(t("laterConfirm", { n: later })))) return;
    setBusy(true);
    setMsg(null);
    setOkMsg(null);
    const r = await api<{ ahead: number | null }>(`/api/public/token/${code}/postpone`, "POST", { skip: later });
    setBusy(false);
    if (r.ok) {
      setOkMsg(t("laterDone", { n: r.data.ahead ?? "–" }));
    } else setMsg(err(r.error));
    reload();
  }

  const s = data.status;
  const live = s === "waiting" || s === "serving" || s === "skipped";
  const upcomingDay = live && !data.isToday;
  const canLater = data.canManage && s === "waiting" && data.isToday && data.behind >= MIN_LATER && data.postponesLeft > 0 && data.ahead !== null;
  // a guest has no login to find the booking again: the message keeps the details and the link
  const share = () => {
    const time = data.slotTime ?? (data.etaTime ? t("waAbout", { time: data.etaTime }) : "");
    const text = t("waBooking", { clinic: data.clinic.name, doctor: data.doctor.name, n: data.number, name: data.name, when: [dayLabel(data.day), time].filter(Boolean).join(", "), url: `${window.location.origin}/t/${code}` });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noreferrer");
  };
  const newWait = data.estWait !== null ? data.estWait + later * data.avgMinutes : later * data.avgMinutes;
  return (
    <Page title={data.clinic.name} back={data.canManage ? "/my" : `/c/${data.clinic.slug}`}>
      {near && (s === "waiting" || s === "serving") && <Card tone="ok"><p className="center"><b>🔔 {near}</b></p></Card>}
      {brk && s === "waiting" && <Card tone="warn"><p className="center"><b>☎ {brk.active ? t("breakBannerNow", { until: brk.until }) : t("breakBannerLater", { from: brk.from, until: brk.until })}</b></p>{brk.reason && <p className="hint center">{brk.reason}</p>}<p className="hint center">{t("breakDelay", { n: duration(brk.minutes) })}</p></Card>}
      <Card tone={s === "serving" ? "ok" : undefined}>
        <p className="center muted">{data.doctor.name}{data.doctor.speciality ? ` · ${data.doctor.speciality}` : ""}</p>
        <p className="center"><b>{dayLabel(data.day)}{data.slotTime ? ` · ${data.slotTime}` : ""}</b></p>
        <p className="lab">{t("yourToken")}</p>
        <div className="bignum mid">{data.number}</div>
        <p className="center"><b>{data.name}</b>{data.guest ? ` · ${t("guestBadge")}` : ""}</p>
        <p className={"status " + s}>{upcomingDay ? t("tk_upcoming") : t("tk_" + s)}</p>
        {s === "serving" && <p className="center">{t("goInside")}</p>}
        {s === "done" && <p className="center"><b>{t("getWell")}</b></p>}
        {s === "cancelled" && data.cancelReason !== null && <DayNote icon="🏥" title={t("byClinic")} text={data.cancelReason} />}
        {s === "waiting" && data.isToday && (
          <div className="stats">
            <div><b>{data.ahead ?? "–"}</b><span>{t("peopleAhead")}</span></div>
            <div><b>{data.estWait !== null ? `~${duration(data.estWait)}` : "–"}</b><span>{t("minWait")}</span></div>
            <div><b>{data.serving ?? "–"}</b><span>{t("nowServing")}{data.servingExtra ? ` · ${t("extraPill")}` : ""}</span></div>
          </div>
        )}
        {s === "waiting" && data.isToday && data.etaTime && data.estWait !== null && data.estWait > 0 && (
          <p className="center"><b>🕒 {t("etaAround", { time: data.etaTime })}</b></p>
        )}
        {s === "waiting" && data.isToday && data.earlyMin > 0 && <p className="center"><b>{t("earlyBy", { n: duration(data.earlyMin), slot: data.slotTime ?? "" })}</b></p>}
        {s === "waiting" && data.isToday && data.delayMin > 0 && <p className="center late">{t("lateBy", { n: duration(data.delayMin), slot: data.slotTime ?? "" })}</p>}
        {s === "waiting" && data.isToday && <p className="hint center">{t(data.avgActual ? "avgReal" : "avgSetting", { n: data.avgMinutes })}</p>}
        {s === "waiting" && <p className="hint">{t("alertHint")}</p>}
        {s === "skipped" && <p className="hint">{t("skippedHint")}</p>}
        <Msg text={msg} />
        <Msg text={okMsg} ok />
      </Card>

      {live && data.guest && (
        <Card tone="info">
          <p><b>{t("waKeepTitle")}</b></p>
          <p className="hint">{t("waKeepHint")}</p>
          <button type="button" className="btn full wa" onClick={share}>{t("waShare")}</button>
          {!data.canManage && <p className="hint">{t("guestBanner")}</p>}
        </Card>
      )}
      {live && data.canManage && <PushPrompt />}
      {live && <Link className="btn full ghost" href={`/c/${data.clinic.slug}`}>{t("bookFamily")}</Link>}

      {canLater && (
        <Card title={t("laterTitle")}>
          <p className="hint">{t("laterHint")}</p>
          <p className="hint">{t("avgNow", { n: data.avgMinutes })}</p>
          <label>{t("laterPick")}
            <select value={later} onChange={(e) => setLater(Number(e.target.value))}>
              {Array.from({ length: data.behind - MIN_LATER + 1 }, (_, i) => MIN_LATER + i).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <p><b>{t("laterNew", { n: (data.ahead ?? 0) + later, m: duration(newWait) })}</b></p>
          <button className="btn full" disabled={busy} onClick={postpone}>{t("laterBtn", { n: later })}</button>
          <p className="hint">{t("laterLeft", { n: data.postponesLeft })}</p>
        </Card>
      )}

      {live && s !== "serving" && data.canManage && <button className="btn ghost full" onClick={cancel}>{t("cancelToken")}</button>}
      {!live && <Link className="btn full" href={`/c/${data.clinic.slug}`}>{t("takeNew")}</Link>}
      {data.clinic.phone && <p className="center"><a href={`tel:${data.clinic.phone}`}>📞 {data.clinic.phone}</a></p>}
      <p className="foot">{data.canManage && <><Link href="/my">{t("myAppointments")}</Link> · </>}<Link href="/privacy">{t("privacy")}</Link></p>
      <PoweredBy />
    </Page>
  );
}
