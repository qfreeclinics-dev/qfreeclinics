"use client";
import FinishDay from "./FinishDay";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, usePoll } from "./client";
import { useApp } from "./AppProvider";
import ExtraTokens from "./ExtraTokens";
import { rememberClinic } from "./home";
import { duration } from "@/lib/duration";
import { Card, Msg, Page, useErr, Skeleton } from "./ui";
import { ask } from "./ask";
import LogoutButton from "./LogoutButton";
import StaffAlerts from "./StaffAlerts";
import ShortBreak from "./ShortBreak";
import TokenShare, { type Issued } from "./TokenShare";
import type { QueueState, StaffTokenView, StaffView } from "@/lib/types";

export default function Dashboard({ id }: { id: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [sel, setSel] = useState<number | null>(null);
  const [ms, setMs] = useState(20000);
  const { data, error, reload } = usePoll<StaffView>(`/api/clinic/${id}/queue${sel ? `?doctor=${sel}` : ""}`, ms);
  useEffect(() => {
    if (data?.refreshSec) setMs(data.refreshSec * 1000);
  }, [data?.refreshSec]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wName, setWName] = useState("");
  const [needExtra, setNeedExtra] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  const [forPatients, setForPatients] = useState(false);
  const walkinForm = useRef<HTMLFormElement>(null);
  const extraBox = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const box = extraBox.current;
    if (extraOpen && box && !box.open) box.showModal();
  }, [extraOpen]);
  const [wMobile, setWMobile] = useState("");
  const [last, setLast] = useState<Issued | null>(null);

  useEffect(() => {
    if (error === "LOGIN_REQUIRED") router.replace(`/login?next=/clinic/${id}`);
  }, [error, id, router]);

  useEffect(() => {
    if (data?.clinic.slug) rememberClinic(data.clinic.slug);
  }, [data?.clinic.slug]);

  if (!data) {
    return (
      <Page title={t("dashboard")} tabs={id} back="/clinic">
        {error && error !== "LOGIN_REQUIRED" ? <Msg text={err(error)} /> : <Skeleton kind="queue" />}
      </Page>
    );
  }

  const c = data.clinic;
  const d = data.doctor;
  const owner = data.role === "owner" || data.role === "super";
  const active = c.status === "active" && Boolean(d?.active);

  async function act(action: string, tokenId?: number) {
    if (!d) return;
    setBusy(true);
    setMsg(null);
    const r = await api(`/api/clinic/${id}/action`, "POST", { doctorId: d.id, action, tokenId });
    setBusy(false);
    if (!r.ok) setMsg(err(r.error));
    reload();
  }

  async function setState(state: QueueState) {
    if (!d) return;
    setMsg(null);
    const r = await api(`/api/clinic/${id}/state`, "POST", { doctorId: d.id, state });
    if (!r.ok) setMsg(err(r.error));
    reload();
  }

  async function walkin(e: FormEvent, extra = false) {
    e.preventDefault();
    setNeedExtra(false);
    if (!d) return;
    setBusy(true);
    setMsg(null);
    const r = await api<{ number?: number; name?: string; mobile?: string | null; link?: string; slotTime?: string | null }>(`/api/clinic/${id}/walkin`, "POST", { doctorId: d.id, name: wName, mobile: wMobile, extra });
    setBusy(false);
    if (r.ok && r.data.number) {
      setLast({ number: r.data.number, name: r.data.name ?? wName, mobile: r.data.mobile ?? null, link: r.data.link ?? "", doctor: d.name, slotTime: r.data.slotTime ?? null });
      setWName("");
      setWMobile("");
      setExtraOpen(false);
    } else {
      setMsg(err(r.error));
      if (r.error === "FULL" || r.error === "CLOSED" || r.error === "NO_SLOT") { setNeedExtra(true); setExtraOpen(true); }
    }
    reload();
  }

  const row = (w: StaffTokenView, kind: "waiting" | "skipped") => (
    <li className="qrow" key={w.id}>
      <div className="qtop">
        <div className="tk">{w.number}</div>
        <div className="who">
          <b>{w.name}</b>
          <small>{w.mobile ?? t("noMobile")} · {t("waitedMin", { n: duration(w.waitingMinutes) })}</small>
          {w.slotTime && <span className="pill">🕒 {w.slotTime}</span>}
          {w.source === "walkin" && <span className="pill">{t("walkin")}</span>}
        </div>
        {w.mobile && <a className="round" href={`tel:${w.mobile}`} aria-label={t("callPatient")} title={t("callPatient")}>📞</a>}
      </div>
      <div className="qacts">
        <button className="btn sm" disabled={busy} onClick={() => act("call", w.id)}>{kind === "skipped" ? t("callNow") : t("call")}</button>
        {kind === "waiting" ? (
          <button className="btn sm ghost" disabled={busy} onClick={() => act("skip", w.id)}>{t("skip")}</button>
        ) : (
          <button className="btn sm ghost" disabled={busy} onClick={() => act("requeue", w.id)}>{t("requeue")}</button>
        )}
        <button className="btn sm ghost danger" disabled={busy} onClick={async () => (await ask(t(kind === "skipped" ? "confirmDeleteSkipped" : "confirmCancel", { n: w.number, name: w.name }), { yes: t("askCancelToken"), danger: true })) && act("cancel", w.id)}>{kind === "skipped" ? t("deleteSkipped") : t("removeFromLine")}</button>
      </div>
    </li>
  );

  return (
    <Page title={c.name} tabs={id} back="/clinic" right={<LogoutButton slug={c.slug} />}>
      <StaffAlerts clinicId={id} />
      {c.status === "pending" && <Card tone="warn"><p>{t("pendingBanner")}</p></Card>}
      {c.status === "suspended" && <Card tone="warn"><p>{t("suspendedBanner")}</p></Card>}
      {c.status === "active" && !data.accepting && d?.active !== false && <Card tone="warn"><p>{t("expiredBanner")}</p></Card>}

      {data.doctors.length === 0 ? (
        <Card tone="warn">
          <p>{owner ? t("noDoctorsOwner") : t("noDoctorsNurse")}</p>
          {owner && <Link className="btn full" href={`/clinic/${id}/doctors`}>{t("doctors")}</Link>}
        </Card>
      ) : (
        <div className="tabs" role="tablist">
          {data.doctors.map((x) => (
            <button key={x.id} role="tab" aria-selected={d?.id === x.id} className={"tab" + (x.active ? "" : " off")} onClick={() => { setSel(x.id); setLast(null); }}>
              {x.name}
              {!x.active && " ⛔"}
            </button>
          ))}
        </div>
      )}

      {d && !d.active && <Card tone="warn"><p>{t("doctorInactive")}</p></Card>}

      {d && (
        <>
          <Card>
            <div className="seg3">
              {(["open", "break", "closed"] as QueueState[]).map((s) => (
                <button key={s} className={"st " + s} aria-pressed={d.queue_state === s} disabled={!active} onClick={() => setState(s)}>
                  {t("state_" + s)}
                </button>
              ))}
            </div>
            <p className="hint">{t("stateHint_" + d.queue_state)}</p>
          </Card>

          {active && <ShortBreak clinicId={id} doctor={d} onChange={reload} />}

          <Card title={t("nowServing")}>
            {data.serving ? (
              <div className="serving">
                <div className="bignum">{data.serving.number}</div>
                <div>
                  <b>{data.serving.name}</b>
                  {data.serving.slotTime && <span className="pill">🕒 {data.serving.slotTime}</span>}
                  {data.serving.source === "walkin" && <span className="pill">{t("walkin")}</span>}
                  <small className="muted">
                    {data.serving.mobile ? <a href={`tel:${data.serving.mobile}`}>{data.serving.mobile}</a> : t("noMobile")} · {t("inMin", { n: duration(data.serving.servingMinutes ?? 0) })}
                  </small>
                </div>
              </div>
            ) : (
              <p className="muted">{t("nobodyIn")}</p>
            )}
            <button className="btn full big" disabled={busy || !active || (!data.waiting.length && !data.serving)} onClick={async () => {
              if (data.serving && !(await ask(t(data.waiting.length ? "confirmDoneNext" : "confirmDone", { n: data.serving.number, name: data.serving.name })))) return;
              void act("next");
            }}>
              {data.waiting.length ? t(data.serving ? "doneCallNext" : "callNext", { n: data.waiting.length }) : t("finishVisit")}
            </button>
            {data.serving && (
              <div className="two">
                <button className="btn ghost" disabled={busy} onClick={async () => data.serving && (await ask(t("confirmDone", { n: data.serving.number, name: data.serving.name }))) && act("done", data.serving.id)}>{t("done")}</button>
                <button className="btn ghost" disabled={busy} onClick={() => act("skip", data.serving?.id)}>{t("noShow")}</button>
              </div>
            )}
            <Msg text={msg} />
          </Card>

          <Card title={t("addWalkin")}>
            <form ref={walkinForm} onSubmit={(e) => void walkin(e)}>
              <div className="two">
                <label>{t("name")}<input required value={wName} onChange={(e) => setWName(e.target.value)} minLength={2} maxLength={40} /></label>
                <label>{t("mobileOptional")}<input inputMode="numeric" value={wMobile} onChange={(e) => setWMobile(e.target.value)} maxLength={14} /></label>
              </div>
              <button className="btn full" disabled={busy || !active}>{t("issueToken")}</button>
            </form>
            {active && (
              <div className="extra">
                {needExtra && <p className="hint">{t("extraHint")}</p>}
                <button type="button" className="btn full ghost" aria-haspopup="dialog" onClick={() => { setForPatients(false); setExtraOpen(true); }}>{t("extraToken")}</button>
              </div>
            )}
            {last && <TokenShare clinic={c.name} token={last} />}
          </Card>

          {active && extraOpen && (
            <dialog ref={extraBox} className="ask" aria-labelledby="extra-title" onClose={() => setExtraOpen(false)} onClick={(e) => e.target === e.currentTarget && setExtraOpen(false)}>
              <p id="extra-title">{t("extraWho")}</p>
              {needExtra && <p className="hint">{t("extraHint")}</p>}
              <button type="button" data-check className="btn full" disabled={busy} onClick={async (e) => {
                // no name yet: close the box and point at the name field
                if (!walkinForm.current?.checkValidity()) {
                  setExtraOpen(false);
                  requestAnimationFrame(() => walkinForm.current?.reportValidity());
                } else if (await ask(t("confirmExtra", { name: wName }))) {
                  setExtraOpen(false);
                  void walkin(e, true);
                }
              }}>{t("extraWalkinOnly")}</button>
              <button type="button" className="btn full ghost" aria-pressed={forPatients} onClick={() => setForPatients(true)}>{t("extraForPatients")}</button>
              {forPatients && <ExtraTokens key={d.id} clinicId={id} doctorId={d.id} left={data.slotsLeft ?? null} consult={d.consult_minutes} onDone={reload} />}
              <button type="button" className="btn full ghost" onClick={() => setExtraOpen(false)}>{t("close")}</button>
            </dialog>
          )}

          <Card title={t("waitingList", { n: data.waiting.length })}>
            {data.waiting.length ? <ul className="list">{data.waiting.map((w) => row(w, "waiting"))}</ul> : <p className="muted">{t("nobodyWaiting")}</p>}
          </Card>

          {data.skipped.length > 0 && (
            <Card tone="warn" title={t("skippedList", { n: data.skipped.length })}>
              <p className="hint">{t("skippedHelp")}</p>
              <ul className="list">{data.skipped.map((w) => row(w, "skipped"))}</ul>
            </Card>
          )}

          <FinishDay key={d.id} clinicId={id} doctorId={d.id} doctor={d.name} waiting={data.waiting.length + data.skipped.length} onDone={reload} />

          <Card title={t("today")}>
            <div className="stats">
              <div><b>{data.issued}</b><span>{t("issued")}</span></div>
              <div><b>{data.done}</b><span>{t("seen")}</span></div>
              <div><b>{data.cancelled}</b><span>{t("cancelledN")}</span></div>
              <div><b>{data.avgMinutes}</b><span>{t("avgMin")}</span></div>
            </div>
          </Card>
        </>
      )}

      <div className="links">
        {d && <Link className="btn" href={`/clinic/${id}/schedule?doctor=${d.id}`}>{t("appointments")}</Link>}
        <Link className="btn ghost" href={`/clinic/${id}/qr`}>{t("qrPoster")}</Link>
        {data.tvOn && <a className="btn ghost" href={`/display/${c.slug}`} target="_blank" rel="noreferrer">📺 {t("tvOpen")}</a>}
        {owner && <Link className="btn ghost" href={`/clinic/${id}/stats`}>{t("stats")}</Link>}
        <Link className="btn ghost" href={`/clinic/${id}/leave`}>🏖 {t("leaveTitle")}</Link>
        {data.role === "doctor" && d && <Link className="btn ghost" href={`/clinic/${id}/doctors/${d.id}`}>{t("myTimetable")}</Link>}
        {owner && <Link className="btn ghost" href={`/clinic/${id}/doctors`}>{t("doctors")}</Link>}
        {owner && <Link className="btn ghost" href={`/clinic/${id}/nurses`}>{t("nursesTitle")}</Link>}
        {owner && <Link className="btn ghost" href={`/clinic/${id}/settings`}>{t("settings")}</Link>}
      </div>
    </Page>
  );
}
