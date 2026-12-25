"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, dayLabel, usePoll } from "./client";
import { useApp } from "./AppProvider";
import { duration } from "@/lib/duration";
import { pollMs } from "@/lib/poll";
import { Card, Msg, Page, useErr, Skeleton, DayNote } from "./ui";
import { ask } from "./ask";
import PoweredBy from "./PoweredBy";
import PushPrompt from "./PushPrompt";
import { levelFor } from "@/lib/queue";
import type { TokenView } from "@/lib/types";

const buzz = (pattern: number[]) => {
  try {
    navigator.vibrate?.(pattern); // not available on iPhone Safari
  } catch {
    /* not supported */
  }
};

export default function TokenPage({ code }: { code: string }) {
  const { t } = useApp();
  const err = useErr();
  const [ms, setMs] = useState(8000);
  const { data, error, reload } = usePoll<TokenView>(`/api/public/token/${code}`, ms);
  useEffect(() => setMs(Math.max(pollMs(data), (data?.refreshSec ?? 0) * 1000)), [data]);
  const [msg, setMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [later, setLater] = useState(1);
  const [busy, setBusy] = useState(false);
  const [near, setNear] = useState<string | null>(null);
  const lastLevel = useRef<number | null>(null);
  const buzzed = useRef(false);
  const brkSeen = useRef<string | null>(null); // the break we already told the patient about (null before the first load)

  const status = data?.status;
  const ahead = data && data.status === "waiting" && data.isToday ? data.ahead : null;

  // The phone vibrates (and a banner shows) when 5, 3 and 1 patients are ahead and when it is the patient's turn.
  // This works while the page is open, for guests and logged-in patients alike. Background alerts need a login (push).
  useEffect(() => {
    if (status === "serving") {
      setNear(t("vibeNow"));
      if (!buzzed.current) {
        buzzed.current = true;
        buzz([300, 150, 300, 150, 600]);
      }
      return;
    }
    const lv = levelFor(ahead);
    if (lv === null) {
      lastLevel.current = null; // moved back behind the 5th place: alert again when we come forward
      setNear(null);
      return;
    }
    const prev = lastLevel.current;
    lastLevel.current = lv;
    setNear(lv === 1 ? t("vibeNext") : t("vibeNear", { n: ahead ?? lv }));
    if (prev === null || lv < prev) buzz(lv === 1 ? [400, 150, 400, 150, 400] : [250, 120, 250]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, ahead]);

  // The doctor's short break: the banner shows while it lasts. If this patient is among the next 3, the phone vibrates when it
  // starts, changes or ends (guests too, while the page is open). The first load only remembers the state, it does not buzz.
  const brk = data?.shortBreak ?? null;
  const brkKey = brk ? `${brk.from}-${brk.until}` : "";
  const loaded = data !== null;
  useEffect(() => {
    if (!data) return;
    const prev = brkSeen.current;
    brkSeen.current = brkKey;
    if (prev === null || prev === brkKey) return;
    if (data.status === "waiting" && data.isToday && data.ahead !== null && data.ahead <= 2) buzz(brkKey ? [500, 200, 500] : [200, 100, 200]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brkKey, loaded]);

  useEffect(() => {
    if (data) setLater((n) => Math.min(Math.max(1, n), Math.max(1, data.behind)));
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
      lastLevel.current = null;
      setOkMsg(t("laterDone", { n: r.data.ahead ?? "–" }));
    } else setMsg(err(r.error));
    reload();
  }

  const s = data.status;
  const live = s === "waiting" || s === "serving" || s === "skipped";
  const upcomingDay = live && !data.isToday;
  const canLater = data.canManage && s === "waiting" && data.isToday && data.behind > 0 && data.postponesLeft > 0 && data.ahead !== null;
  const maxLater = Math.min(data.behind, 10);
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
        {s === "cancelled" && data.cancelReason !== null && <DayNote icon="🏥" title={t("byClinic")} text={data.cancelReason} />}
        {s === "waiting" && data.isToday && (
          <div className="stats">
            <div><b>{data.ahead ?? "–"}</b><span>{t("peopleAhead")}</span></div>
            <div><b>{data.estWait !== null ? `~${duration(data.estWait)}` : "–"}</b><span>{t("minWait")}</span></div>
            <div><b>{data.serving ?? "–"}</b><span>{t("nowServing")}</span></div>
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

      {s === "waiting" && data.isToday && typeof navigator.vibrate === "function" && (
        // browsers let a page vibrate only after it has been tapped once, so this is both the switch-on and the test
        <button type="button" className="btn full ghost" onClick={() => buzz([300, 150, 300])}>{t("vibeTest")}</button>
      )}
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
              {Array.from({ length: maxLater }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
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
