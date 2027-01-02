"use client";
import { tokenNo } from "@/lib/numbering";
import { to12 } from "@/lib/time12";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, dayLabel, usePoll } from "./client";
import { useApp } from "./AppProvider";
import { duration } from "@/lib/duration";
import { pollMs } from "@/lib/poll";
import { Card, Msg, Page, useErr, Skeleton, DayNote, Notice } from "./ui";
import { ask } from "./ask";
import PoweredBy from "./PoweredBy";
import PushPrompt from "./PushPrompt";
import InstallApp from "./InstallApp";
import { rememberClinic } from "./home";
import { keepToken } from "./savedTokens";
import { MIN_LATER } from "@/lib/queue";
import { farFromSlot } from "@/lib/reminder";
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

  // the installed app opens on this clinic's page: it must know the clinic and this token
  const slug = data?.clinic.slug;
  useEffect(() => {
    if (!data || code.startsWith("demo-") || !["waiting", "serving", "skipped"].includes(data.status)) return;
    rememberClinic(data.clinic.slug);
    keepToken(data.clinic.slug, { code, n: data.number, name: data.name, day: data.day });
  }, [slug, code]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const far = data.slotTime !== null && farFromSlot(`${data.day}T${data.slotTime}:00+05:30`, Date.now());
  const live = s === "waiting" || s === "serving" || s === "skipped";
  const upcomingDay = live && !data.isToday;
  const canLater = data.canManage && !data.waitlist && s === "waiting" && data.isToday && data.behind >= MIN_LATER && data.postponesLeft > 0 && data.ahead !== null;
  // a guest has no login to find the booking again: the message keeps the details and the link
  const share = () => {
    const time = (data.slotTime ? to12(data.slotTime) : null) ?? (data.etaTime ? t("waAbout", { time: data.etaTime }) : "");
    const text = t("waBooking", { clinic: data.clinic.name, doctor: data.doctor.name, n: data.number, name: data.name, when: [dayLabel(data.day), time].filter(Boolean).join(", "), url: `${window.location.origin}/t/${code}` });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noreferrer");
  };
  return (
    <Page title={data.clinic.name} back={data.canManage ? "/my" : `/c/${data.clinic.slug}`}>
      {brk && s === "waiting" && <Notice icon="☕" title={brk.active ? t("breakBannerNow", { until: brk.until }) : t("breakBannerLater", { from: brk.from, until: brk.until })} />}

      {/* only what a patient looks for: the number, who is inside, how many are ahead, and about when */}
      <section className={"min is-" + s}>
        <header>
          <p className="min-doc">{data.doctor.name}{data.doctor.speciality && <small> · {data.doctor.speciality}</small>}</p>
          <p className="min-sub">{dayLabel(data.day)}</p>
        </header>
        {data.waitlist && <p className="min-pill">{t("waitList")}</p>}
        <p className="min-lab">{t("yourToken")}</p>
        <div className="min-no">{tokenNo(data.number)}</div>
        <p className="min-name">{data.name}{data.guest ? ` · ${t("guestBadge")}` : ""}</p>
        <div className="min-tear" aria-hidden="true" />
        {s === "waiting" && data.waitlist ? (
          // no time can be promised to the waiting list: only who is inside
          <>
            <div className="min-two one">
              <div><b>{data.serving === null ? "–" : tokenNo(data.serving)}</b><span>{t("nowServing")}</span></div>
            </div>
            <p className="min-calm">{t("waitNote")}</p>
            <p className="min-tip">🔔 {t("waitAlert")}</p>
          </>
        ) : s === "waiting" && data.isToday ? (
          <>
            {/* a booked time still far away: line numbers would read as "go now" */}
            {!far && (
              <div className="min-two">
                <div><b>{data.serving === null ? "–" : tokenNo(data.serving)}</b><span>{t("nowServing")}</span></div>
                <div><b>{data.ahead ?? "–"}</b><span>{t("aheadShort")}</span></div>
                <div><b>{data.avgMinutes}</b><span>{t("perPatientShort")}</span></div>
              </div>
            )}
            {/* the booked time stays the main thing; an expected time is added only when the doctor is late */}
            <div className="min-when">
              {data.slotTime
                ? <p className="go"><span>{t("bookedTime")}</span><b>{to12(data.slotTime)}</b></p>
                : data.etaTime ? <p className="go"><span>{t("comeNow")}</span><b>{to12(data.etaTime)}</b></p> : null}
            </div>
            {data.slotTime && data.delayMin > 0 && data.etaTime && (
              <p className="late">{t(brk?.active ? "lateBreak" : data.notStarted ? "lateNotStarted" : "lateExpected", { n: duration(data.delayMin), time: data.etaTime })}</p>
            )}
            {data.earlyMin > 0 && !far && <p className="min-calm">{data.slotTime ? t("earlyBy", { slot: data.slotTime }) : t("comeSoon")}</p>}
            <p className="min-tip">🔔 {t(far ? "alertSlot" : "alertShort")}</p>
          </>
        ) : (
          <>
            <p className="min-pill">{upcomingDay ? t("tk_upcoming") : t("tk_" + s)}</p>
            {(upcomingDay || s === "skipped") && data.slotTime && <div className="min-when"><p className="go"><span>{t("bookedTime")}</span><b>{to12(data.slotTime)}</b></p></div>}
            {upcomingDay && data.slotTime && <p className="min-tip">🔔 {t("alertSlot")}</p>}
          </>
        )}
      </section>

      <Msg text={msg} />
      <Msg text={okMsg} ok />
      {s === "serving" && <Card tone="ok"><p className="center"><b>{t("goInside")}</b></p></Card>}
      {s === "done" && <Card tone="ok"><p className="center"><b>{t("getWell")}</b></p></Card>}
      {data.nextVisit && (
        <Card tone="info">
          <p><b>📅 {t("nvTitle")}: {dayLabel(data.nextVisit.dueOn)}</b></p>
          <p>{[data.nextVisit.reason, data.nextVisit.doctor].filter(Boolean).join(" · ")}</p>
          <p className="hint">{t("nvAboutToken")} {!data.canManage && t("nvLoginHint")}</p>
          {data.canManage && <Link className="btn full ghost" href={`/next-visits?c=${data.clinic.slug}`}>{t("nvList")}</Link>}
        </Card>
      )}
      {s === "skipped" && <Notice icon="⏭" title={t("skippedHint")} />}
      {s === "cancelled" && data.cancelReason !== null && <DayNote icon="🏥" title={t("byClinic")} text={data.cancelReason} />}

      {live && data.canManage && <PushPrompt />}
      {live && data.guest && <button type="button" className="btn full wa" onClick={share}>{t("waShare")}</button>}
      {!live && <Link className="btn full" href={`/c/${data.clinic.slug}`}>{t("takeNew")}</Link>}
      {data.clinic.phone && <a className="btn full ghost" href={`tel:${data.clinic.phone}`}>📞 {t("callClinic")}</a>}
      <InstallApp compact slug={data.clinic.slug} logoVersion={data.clinic.logoVersion} name={data.clinic.name} />

      {/* everything else waits until it is asked for */}
      {live && (
        <details className="card tk-more">
          <summary>{t("more")}</summary>
          <p className="hint">{data.name} · {dayLabel(data.day)}{data.slotTime ? ` · ${to12(data.slotTime)}` : ""}</p>
          <Link className="btn full ghost" href={`/c/${data.clinic.slug}`}>{t("bookFamily")}</Link>
          {canLater && (
            <>
              <label>{t("laterPick")}
                <select value={later} onChange={(e) => setLater(Number(e.target.value))}>
                  {Array.from({ length: data.behind - MIN_LATER + 1 }, (_, i) => MIN_LATER + i).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <button type="button" className="btn full ghost" disabled={busy} onClick={postpone}>{t("laterBtn", { n: later })}</button>
            </>
          )}
          {s !== "serving" && data.canManage && <button type="button" className="textbtn tk-cancel" onClick={cancel}>{t("cancelToken")}</button>}
        </details>
      )}
      <p className="foot">{data.canManage && <><Link href="/my">{t("myAppointments")}</Link> · </>}<Link href="/privacy">{t("privacy")}</Link></p>
      <PoweredBy />
    </Page>
  );
}
