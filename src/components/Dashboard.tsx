"use client";
import { tokenNo } from "@/lib/numbering";
import { to12 } from "@/lib/time12";
import FinishDay from "./FinishDay";
import VisitSheet from "./VisitSheet";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, usePoll } from "./client";
import { useApp } from "./AppProvider";
import ExtraTokens from "./ExtraTokens";
import { rememberClinic } from "./home";
import { duration } from "@/lib/duration";
import { Card, Msg, Page, useErr, Skeleton, Notice } from "./ui";
import { ask } from "./ask";
import StaffAlerts from "./StaffAlerts";
import { breakMinutesLeft } from "@/lib/brk";
import { farFromSlot } from "@/lib/reminder";
import { istParts } from "@/lib/slots";
import ShortBreak from "./ShortBreak";
import TokenShare, { type Issued } from "./TokenShare";
import type { QueueState, StaffTokenView, StaffView } from "@/lib/types";
import { mobileInput } from "@/lib/validate";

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
  const [forPatients, setForPatients] = useState(false);
  const walkinForm = useRef<HTMLFormElement>(null);
  const [past, setPast] = useState<"finished" | "dropped" | null>(null); // which list is open under today's counts
  const [visit, setVisit] = useState<StaffTokenView | null>(null); // "next visit" being set for the patient inside
  const [onWa, setOnWa] = useState(true); // the typed mobile has WhatsApp
  const menu = useRef<HTMLDialogElement>(null);
  const times = useRef<HTMLDialogElement>(null);
  const [toast, setToast] = useState<string | null>(null);
  // a success message goes away by itself
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  const [picked, setPicked] = useState<"line" | "wait" | "absent" | null>(null);
  const [wMobile, setWMobile] = useState("");
  // slot booking clinics: today's free times for the walk-in form; none chosen = the first free one
  const [wSlot, setWSlot] = useState("");
  const [free, setFree] = useState<{ doctor: number; slots: { at: string; time: string }[] }>({ doctor: 0, slots: [] });
  const [slotsAsked, setSlotsAsked] = useState(0);
  const [last, setLast] = useState<Issued | null>(null);

  useEffect(() => {
    if (error === "LOGIN_REQUIRED") router.replace(`/login?next=/clinic/${id}`);
  }, [error, id, router]);

  useEffect(() => {
    if (data?.clinic.slug) rememberClinic(data.clinic.slug);
  }, [data?.clinic.slug]);

  const slotDoctor = data?.slotBooking ? data.doctor?.id : undefined;
  useEffect(() => {
    if (!slotDoctor) return;
    let stale = false;
    void api<{ slots?: { at: string; time: string; free: boolean }[] }>(`/api/clinic/${id}/schedule?doctor=${slotDoctor}`, "GET").then((r) => {
      if (!stale && r.ok) setFree({ doctor: slotDoctor, slots: (r.data.slots ?? []).filter((s) => s.free) });
    });
    return () => { stale = true; };
  }, [id, slotDoctor, data?.issued, data?.cancelled, slotsAsked]);

  if (!data) {
    return (
      <Page title={t("dashboard")} tabs={id} back="/clinic">
        {error && error !== "LOGIN_REQUIRED" ? <Msg text={err(error)} /> : <Skeleton kind="desk" />}
      </Page>
    );
  }

  const c = data.clinic;
  const extras = data.waiting.filter((w) => w.extra);
  const booked = data.waiting.filter((w) => !w.extra);
  const d = data.doctor;
  // another doctor was tapped and their line has not arrived yet: what we hold is still the old doctor's
  const switching = sel !== null && d?.id !== sel;
  // until somebody picks a tab: the line, or the waiting list when only that one has people
  const tab = picked ?? (!booked.length && extras.length ? "wait" : "line");
  const shown = tab === "line" ? booked : tab === "wait" ? extras : data.skipped;
  const owner = data.role === "owner" || data.role === "super";
  const active = c.status === "active" && Boolean(d?.active);
  const onLeave = Boolean(data.onLeave);
  // tokens can be given: the doctor is on the plan and is not on leave today
  const giving = active && !onLeave;
  const onBreak = Boolean(d && breakMinutesLeft(d, Date.now()) > 0);
  const paused = data.paused ?? { online: false, walkin: false };
  const freeSlots = data.slotBooking && free.doctor === d?.id ? free.slots : [];
  // a time chosen earlier that is no longer free counts as not chosen
  const chosen = freeSlots.some((s) => s.at === wSlot) ? wSlot : "";

  async function act(action: string, tokenId?: number) {
    if (!d) return;
    setBusy(true);
    setMsg(null);
    const r = await api(`/api/clinic/${id}/action`, "POST", { doctorId: d.id, action, tokenId });
    setBusy(false);
    if (!r.ok) setMsg(err(r.error));
    reload();
  }

  async function changeState(state: QueueState) {
    if (!d || d.queue_state === state) return;
    if (!(await ask(t("confirmState", { doctor: d.name, state: t("state_" + state) }) + " " + t("stateHint_" + state)))) return;
    menu.current?.close();
    await setState(state);
  }

  async function resume() {
    if (!d || !(await ask(t("confirmResume", { doctor: d.name })))) return;
    setMsg(null);
    const r = await api(`/api/clinic/${id}/resume`, "POST", { doctorId: d.id });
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
    const r = await api<{ number?: number; name?: string; mobile?: string | null; link?: string; slotTime?: string | null }>(`/api/clinic/${id}/walkin`, "POST", { doctorId: d.id, name: wName, mobile: wMobile, extra, slotAt: extra ? undefined : chosen || undefined });
    setBusy(false);
    if (r.ok && r.data.number) {
      setLast({ number: r.data.number, name: r.data.name ?? wName, mobile: r.data.mobile ?? null, link: r.data.link ?? "", doctor: d.name, slotTime: r.data.slotTime ?? null, whatsapp: onWa });
      setOnWa(true);
      setWName("");
      setWMobile("");
      setWSlot("");
    } else {
      setMsg(err(r.error));
      if (r.error === "FULL" || r.error === "CLOSED" || r.error === "NO_SLOT") setNeedExtra(true);
      setSlotsAsked((n) => n + 1); // the chosen time may have just gone
    }
    reload();
  }

  async function pause(kind: "online" | "walkin", on: boolean) {
    if (!d) return;
    if (on && !(await ask(t(kind === "online" ? "confirmPauseOnline" : "confirmPauseWalkin", { doctor: d.name })))) return;
    setMsg(null);
    menu.current?.close();
    const r = await api(`/api/clinic/${id}/pause`, "POST", { doctorId: d.id, kind, on });
    if (!r.ok) setMsg(err(r.error));
    reload();
  }

  const cancel = async (w: StaffTokenView, kind: "waiting" | "skipped") =>
    (await ask(t(kind === "skipped" ? "confirmDeleteSkipped" : "confirmCancel", { n: w.number, name: w.name }), { yes: t("askCancelToken"), danger: true })) && act("cancel", w.id);

  // line and waiting list look the same: the buttons get their own row, so the name stays readable
  const lineRow = (w: StaffTokenView) => (
    <li className="qrow qline under" key={w.id}>
      <div className="qtop">
        <div className="tk">{tokenNo(w.number)}</div>
        <div className="who">
          <b>{w.name}</b>
          {(w.slotTime || w.waitingMinutes > 0) && <small>{[w.slotTime && `🕒 ${to12(w.slotTime)}`, w.waitingMinutes > 0 && t("waitedMin", { n: duration(w.waitingMinutes) })].filter(Boolean).join(" · ")}</small>}
        </div>
        {w.mobile && <a className="round" href={`tel:${w.mobile}`} aria-label={t("callPatient")} title={t("callPatient")}>📞</a>}
      </div>
      <div className="qacts">
        <button className="btn sm" disabled={busy} onClick={() => act("call", w.id)}>{t(w.extra ? "sendInNow" : "call")}</button>
        <button className="btn sm" disabled={busy} onClick={() => act("skip", w.id)}>{t("noShow")}</button>
        <button className="btn sm ghost danger" disabled={busy} onClick={() => void cancel(w, "waiting")}>{t("removeFromLine")}</button>
      </div>
    </li>
  );

  // same design as the line; "Arrived" puts them next, "Send in now" takes them straight in
  const skippedRow = (w: StaffTokenView) => (
    <li className="qrow qline under" key={w.id}>
      <div className="qtop">
        <div className="tk">{tokenNo(w.number)}</div>
        <div className="who">
          <b>{w.name}</b>
          {w.slotTime && <small>🕒 {to12(w.slotTime)}</small>}
        </div>
        {w.mobile && <a className="round" href={`tel:${w.mobile}`} aria-label={t("callPatient")} title={t("callPatient")}>📞</a>}
      </div>
      <div className="qacts">
        <button className="btn sm" disabled={busy} onClick={() => act("call", w.id)}>{t("sendInNow")}</button>
        <button className="btn sm" disabled={busy} onClick={() => act("requeue", w.id)}>{t("arrived")}</button>
        <button className="btn sm ghost danger" disabled={busy} onClick={() => void cancel(w, "skipped")}>{t("removeFromLine")}</button>
      </div>
    </li>
  );

  return (
    <Page title={c.name} tabs={id} back="/clinic">
      <div className="slim"><StaffAlerts clinicId={id} onlyAsk /></div>
      {c.status === "pending" && <Notice icon="⏳" title={t("pendingBanner")} />}
      {c.status === "suspended" && <Notice icon="⛔" title={t("suspendedBanner")} />}
      {c.status === "active" && !data.accepting && d?.active !== false && <Notice icon="🚫" title={t("expiredBanner")} />}

      {toast && <p className="toast" role="status">✓ {toast}</p>}

      <dialog ref={times} className="sheet" aria-label={t("extraForPatients")} onClose={() => setForPatients(false)} onClick={(e) => e.target === times.current && times.current?.close()}>
        <div className="sheet-in">
          <div className="sheet-head">
            <b>{t("extraForPatients")}<small>{d?.name}</small></b>
            <button type="button" className="x" aria-label={t("close")} onClick={() => times.current?.close()}>✕</button>
          </div>
          {forPatients && d && <ExtraTokens key={d.id} clinicId={id} doctorId={d.id} left={data.slotsLeft ?? null} consult={d.consult_minutes} onDone={(added) => { if (added) { times.current?.close(); setToast(added); } reload(); }} />}
        </div>
      </dialog>

      <dialog ref={menu} className="sheet" aria-label={t("menu")} onClick={(e) => e.target === menu.current && menu.current?.close()}>
        <div className="sheet-in">
          <div className="sheet-head">
            <b>{d?.name ?? c.name}<small>{t("todayActions")}</small></b>
            <button type="button" className="x" aria-label={t("close")} onClick={() => menu.current?.close()}>✕</button>
          </div>
          {d && (
            <>
              {active && <ShortBreak key={d.id} clinicId={id} doctor={d} onChange={() => { menu.current?.close(); reload(); }} />}
              {/* here any time; on the page itself it shows only when the day is full */}
              {giving && (
                <button type="button" className="action" aria-haspopup="dialog" onClick={() => { menu.current?.close(); setForPatients(true); times.current?.showModal(); }}>
                  <i aria-hidden="true">＋</i>
                  <span><b>{t("extraForPatients")}</b><small>{t("extraForPatientsSub")}</small></span>
                  <em aria-hidden="true">›</em>
                </button>
              )}
              {active && (
                <div className="pausebox">
                  {(["online", "walkin"] as const).map((k) => (
                    <button key={k} type="button" className="action" onClick={() => void pause(k, !paused[k])}>
                      <i aria-hidden="true">{paused[k] ? "▶" : "⏸"}</i>
                      <span><b>{t((paused[k] ? "resume" : "pause") + (k === "online" ? "Online" : "Walkin"))}</b><small>{paused[k] ? t("pausedNow") : t(k === "online" ? "pauseOnlineSub" : "pauseWalkinSub")}</small></span>
                      <em aria-hidden="true">›</em>
                    </button>
                  ))}
                </div>
              )}
              <FinishDay key={"f" + d.id} clinicId={id} doctorId={d.id} doctor={d.name} waiting={data.waiting.length + data.skipped.length} onDone={reload} />
            </>
          )}
        </div>
      </dialog>

      {data.doctors.length === 0 ? (
        <Card tone="warn">
          <p>{owner ? t("noDoctorsOwner") : t("noDoctorsNurse")}</p>
          {owner && <Link className="btn full" href={`/clinic/${id}/doctors`}>{t("doctors")}</Link>}
        </Card>
      ) : (
        <div className="tabs" role="tablist">
          {data.doctors.map((x) => (
            <button key={x.id} role="tab" aria-selected={(sel ?? d?.id) === x.id} className={"tab" + (x.active ? "" : " off")} onClick={() => { setSel(x.id); setLast(null); }}>
              {x.name}
              {!x.active && " ⛔"}
            </button>
          ))}
        </div>
      )}

      {switching && (error ? <Msg text={err(error)} /> : <Skeleton kind="desk" />)}

      {!switching && d && !d.active && <Notice icon="⛔" title={t("doctorInactive")} />}

      {!switching && d && (
        <>
          {/* a break that is on or coming also shows on the page */}
          {giving && onBreak && <Card><ShortBreak key={d.id} clinicId={id} doctor={d} onChange={reload} /></Card>}

          {onLeave && (
            <Notice icon="🏖" title={t("leaveToday", { doctor: d.name })}>
              {d.active && <button type="button" className="btn full" onClick={() => void resume()}>{t("cancelTodayLeave")}</button>}
            </Notice>
          )}

          {giving && d.queue_state !== "open" && (
            <Notice icon={d.queue_state === "break" ? "☕" : "⛔"} title={t("stateHint_" + d.queue_state)}>
              <button type="button" className="btn full" onClick={() => void changeState("open")}>{t("openAgain")}</button>
            </Notice>
          )}

          {giving && data.onlineStopped && <Notice icon="📵" title={t("onlineOffDesk")} text={t("onlineOffDeskText")} />}

          {giving && (paused.online || paused.walkin) && (
            <Notice icon="⏸" title={[paused.online && t("onlineIsPaused"), paused.walkin && t("walkinIsPaused")].filter(Boolean).join(" · ")}>
              <button type="button" className="btn full ghost" onClick={() => menu.current?.showModal()}>{t("changePause")}</button>
            </Notice>
          )}

          <section className="card">
            <div className="cardhead">
              <h2>{t("addPatient")}{data.slotsLeft !== null && data.slotsLeft !== undefined && ` (${t("nLeft", { n: data.slotsLeft })})`}</h2>
              <button type="button" className="dots" disabled={onLeave} aria-haspopup="dialog" aria-label={t("menu")} onClick={() => menu.current?.showModal()}>⋮</button>
            </div>
            <form ref={walkinForm} onSubmit={(e) => void walkin(e)}>
              <div className="two">
                <label>{t("name")}<input required value={wName} onChange={(e) => setWName(e.target.value)} minLength={2} maxLength={40} /></label>
                <label>{t("mobileOptional")}<input inputMode="numeric" value={wMobile} onChange={(e) => setWMobile(mobileInput(e.target.value))} /></label>
              </div>
              {wMobile && <label className="check wa-same"><input type="checkbox" checked={onWa} onChange={(e) => setOnWa(e.target.checked)} /><span>{t("sameWa")}</span></label>}
              {giving && freeSlots.length > 0 && (
                <label>{t("slotOptional")}
                  <select value={chosen} onChange={(e) => setWSlot(e.target.value)} onFocus={() => setSlotsAsked((n) => n + 1)}>
                    <option value="">{t("firstFreeSlot")}</option>
                    {freeSlots.map((s) => <option key={s.at} value={s.at}>{to12(s.time)}</option>)}
                  </select>
                </label>
              )}
              <button className="btn full" disabled={busy || !giving || paused.walkin}>{t("issueToken")}</button>
              {giving && (
                <div className="extra">
                  {needExtra && <p className="hint">{t("extraHint")}</p>}
                  <button type="button" data-check className="btn full ghost" disabled={busy || paused.walkin} onClick={async (e) => walkinForm.current?.reportValidity() && (await ask(t("confirmExtra", { name: wName }))) && void walkin(e, true)}>{t("addToWaiting")}</button>
                </div>
              )}
            </form>
            {/* more bookable times: needed only when the day is full */}
            {giving && (needExtra || (data.slotsLeft !== null && data.slotsLeft !== undefined && data.slotsLeft <= 0)) && (
              <>
                <button type="button" className="action more" aria-haspopup="dialog" onClick={() => { setForPatients(true); times.current?.showModal(); }}>
                  <i aria-hidden="true">＋</i>
                  <span><b>{t("extraForPatients")}</b><small>{t("extraForPatientsSub")}</small></span>
                  <em aria-hidden="true">›</em>
                </button>
              </>
            )}
            {last && <TokenShare clinic={c.name} token={last} />}
          </section>

          <section className="card nowcard">
            <h2>{t("nowServing")}</h2>
            {data.serving ? (
              <div className="serving">
                <div className="bignum">{tokenNo(data.serving.number)}</div>
                <div>
                  <b>{data.serving.name}</b>
                  {data.serving.slotTime && <span className="pill">🕒 {to12(data.serving.slotTime)}</span>}
                  {data.serving.source === "walkin" && <span className="pill">{t(data.serving.extra ? "extraPill" : "walkin")}</span>}
                  <small className="muted">
                    {data.serving.mobile ? <a href={`tel:${data.serving.mobile}`}>{data.serving.mobile}</a> : t("noMobile")} · {t("inMin", { n: duration(data.serving.servingMinutes ?? 0) })}
                  </small>
                </div>
              </div>
            ) : (
              <div className="serving idle">
                <div className="bignum">{data.waiting.length}<i>{t("waitingShort")}</i></div>
                <div>
                  <b>{t(data.waiting.length ? "readyTitle" : "nobodyWaiting")}</b>
                  <small>{t(data.waiting.length ? "readySub" : "idleSub")}</small>
                </div>
              </div>
            )}
            <div className={data.serving && data.nextVisit ? "nv-two" : undefined}>
              <button className="btn full big" disabled={busy || !active || (!data.waiting.length && !data.serving)} onClick={async () => {
                // with slot booking the next patient may not be there yet: "Done" only finishes the one inside
                const only = data.serving && data.slotBooking;
                if (data.serving && !(await ask(t(!only && data.waiting.length ? "confirmDoneNext" : "confirmDone", { n: data.serving.number, name: data.serving.name })))) return;
                // the next one in line booked for much later: ask before calling them hours early
                const next = data.waiting[0];
                if (!only && next?.slotTime && farFromSlot(`${istParts(new Date().toISOString()).day}T${next.slotTime}:00+05:30`, Date.now())
                  && !(await ask(t("confirmEarlyCall", { n: tokenNo(next.number), name: next.name, time: to12(next.slotTime) })))) return;
                void (only ? act("done", data.serving?.id) : act("next"));
              }}>
                {data.serving && data.slotBooking ? t("deskDone") : data.waiting.length ? t(data.serving || data.done ? "nextPatient" : "callFirst") : t("finishVisit")}
              </button>
              {data.serving && data.nextVisit && <button type="button" className="btn nv-btn" disabled={busy || !data.serving.mobile} onClick={() => setVisit(data.serving)}>📅 {t("nvTitle")}</button>}
            </div>
            {visit && d && (
              <VisitSheet title={`${t("nvTitle")} · ${visit.name}`} doctors={data.doctors.filter((x) => x.active)} doctorId={d.id}
                save={t("nvSaveDone")} onClose={() => setVisit(null)}
                onSave={async (v) => {
                  const r = await api(`/api/clinic/${id}/next-visits`, "POST", { tokenId: visit.id, doctorId: v.doctorId, dueOn: v.dueOn, reason: v.reason });
                  if (!r.ok) return err(r.error);
                  setVisit(null);
                  setToast(t("nvSaved", { name: visit.name }));
                  // this patient is finished; the next one is called only when the desk taps for it
                  void act("done", visit.id);
                  return null;
                }} />
            )}
            {data.serving && <button className="textbtn" disabled={busy} onClick={() => act("skip", data.serving?.id)}>{t("noShow")}</button>}
            <Msg text={msg} />
          </section>

          <section className="card board">
            <div className="segs" role="tablist">
              {([["line", "tabLine", booked.length], ["wait", "tabWait", extras.length], ["absent", "tabAbsent", data.skipped.length]] as const).map(([k, label, n]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setPicked(k)}>
                  {t(label)} <i>({n})</i>
                </button>
              ))}
            </div>
            {shown.length ? (
              <ul className="list">{shown.map(tab === "absent" ? skippedRow : lineRow)}</ul>
            ) : (
              <p className="muted center empty">{t("nobodyHere")}</p>
            )}
          </section>


          <section className="card">
            <h2>{t("today")}</h2>
            <div className="counts">
              {([["issued", data.issued], ["seen", data.done], ["cancelledN", data.cancelled], ["avgMin", data.avgMinutes]] as const).map(([k, n]) => {
                const list = k === "seen" ? "finished" : k === "cancelledN" ? "dropped" : null;
                const body = <><b>{n}</b><span>{t(k)}{list && (past === list ? " ▴" : " ▾")}</span></>;
                // seen and cancelled open their list; the other two are only numbers
                return list ? (
                  <button key={k} type="button" className={"c-" + k} aria-expanded={past === list} onClick={() => setPast(past === list ? null : list)}>{body}</button>
                ) : (
                  <div key={k} className={"c-" + k}>{body}</div>
                );
              })}
            </div>
            {past && (data[past]?.length ? (
              <ul className="list">
                {data[past].map((w) => (
                  <li className="qrow qline" key={w.id}>
                    <div className="tk">{tokenNo(w.number)}</div>
                    <div className="who"><b>{w.name}</b><small>{[w.slotTime && `🕒 ${to12(w.slotTime)}`, w.mobile].filter(Boolean).join(" · ")}</small></div>
                    {w.mobile && <a className="round" href={`tel:${w.mobile}`} aria-label={t("callPatient")} title={t("callPatient")}>📞</a>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted center empty">{t("nobodyHere")}</p>
            ))}
          </section>
        </>
      )}

    </Page>
  );
}
