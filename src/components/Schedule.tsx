"use client";
import { tokenNo } from "@/lib/numbering";
import { to12 } from "@/lib/time12";
import DateInput from "./DateInput";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, dayLabel } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr, Skeleton, DayNote } from "./ui";
import { ask } from "./ask";
import TokenShare, { type Issued } from "./TokenShare";
import type { StaffView } from "@/lib/types";
import { STAFF_BOOK_DAYS } from "@/lib/leave";
import { addDays } from "@/lib/time";
import { mobileInput } from "@/lib/validate";

interface Booking { id: number; number: number; name: string; mobile: string | null; status: string; source: string }
interface Slot { time: string; at: string; free: boolean; booking: Booking | null }
interface Day { day: string; kind: string; closed?: boolean; tooFar?: boolean; reason?: string | null; slots: Slot[]; orphans: { id: number; number: number; name: string; mobile: string | null; status: string; time: string }[] }

const todayLocal = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

/** The front desk's appointment book: pick a doctor and a date, tap a free slot, enter the patient. */
export default function Schedule({ id }: { id: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [doctors, setDoctors] = useState<StaffView["doctors"]>([]);
  const [did, setDid] = useState<number | null>(null);
  const [day, setDay] = useState(todayLocal());
  // the doctor and date the list on screen belongs to
  const [got, setGot] = useState<{ key: string; day: Day } | null>(null);
  const [failed, setFailed] = useState("");
  const wanted = useRef("");
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [onWa, setOnWa] = useState(true); // the typed mobile has WhatsApp
  const [msg, setMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [clinicName, setClinicName] = useState("");
  const [last, setLast] = useState<Issued | null>(null);

  useEffect(() => {
    void (async () => {
      const want = new URLSearchParams(window.location.search).get("doctor");
      const r = await api<StaffView>(`/api/clinic/${id}/queue${want ? `?doctor=${want}` : ""}`);
      if (r.error === "LOGIN_REQUIRED") return router.replace(`/login?next=/clinic/${id}/schedule`);
      if (!r.ok) return setMsg(err(r.error));
      setDoctors(r.data.doctors);
      setClinicName(r.data.clinic.name);
      setDid(r.data.doctor?.id ?? null);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const load = useCallback(async () => {
    if (!did) return;
    const key = `${did}|${day}`;
    wanted.current = key;
    setFailed("");
    const r = await api<Day>(`/api/clinic/${id}/schedule?doctor=${did}&day=${day}`);
    if (wanted.current !== key) return; // another date was picked meanwhile
    if (r.ok) setGot({ key, day: r.data });
    else { setMsg(err(r.error)); setFailed(key); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, did, day]);
  useEffect(() => { void load(); }, [load]);

  async function book(e: FormEvent, at: string) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setOkMsg(null);
    const r = await api<{ number: number; name: string; mobile: string; link: string }>(`/api/clinic/${id}/book`, "POST", { doctorId: did, slotAt: at, name, mobile });
    setBusy(false);
    if (r.ok) {
      setOpen(null);
      setName("");
      setMobile("");
      setOkMsg(t("booked"));
      setLast({ number: r.data.number, name: r.data.name, mobile: r.data.mobile, link: r.data.link, doctor: doctors.find((x) => x.id === did)?.name ?? "", slotTime: at.slice(11, 16), whatsapp: onWa });
      setOnWa(true);
    } else setMsg(err(r.error));
    void load();
  }

  async function cancel(tokenId: number) {
    if (!(await ask(t("confirmCancel"), { yes: t("askCancelToken"), danger: true }))) return;
    const r = await api(`/api/clinic/${id}/action`, "POST", { doctorId: did, action: "cancel", tokenId });
    if (!r.ok) setMsg(err(r.error));
    void load();
  }

  const data = got && got.key === `${did}|${day}` ? got.day : null;
  // also while the doctors are still loading; not after an error, where the message says what happened
  const loading = !data && (did ? failed !== `${did}|${day}` : !msg);

  return (
    <Page title={t("appointments")} tabs={id} back={`/clinic/${id}`}>
      <Card>
        <div className="tabs">
          {doctors.map((x) => (
            <button key={x.id} className={"tab" + (x.active ? "" : " off")} aria-selected={did === x.id} disabled={!x.active} onClick={() => { setDid(x.id); setOpen(null); }}>{x.name}</button>
          ))}
        </div>
        <label>{t("date")}<DateInput value={day} min={todayLocal()} max={addDays(todayLocal(), STAFF_BOOK_DAYS)} onChange={(e) => { setDay(e.target.value || todayLocal()); setOpen(null); }} /></label>
        <Msg text={msg} />
        <Msg text={okMsg} ok />
        {last && <TokenShare clinic={clinicName} token={last} />}
      </Card>

      {loading && <Card><Skeleton kind="list" /></Card>}

      {data && (
        <Card title={dayLabel(data.day)}>
          {!data.closed && data.kind === "leave" && <DayNote icon="🏖" title={t("onLeave")} />}
          {data.tooFar ? <DayNote icon="📅" title={t("tooFar", { n: STAFF_BOOK_DAYS })} /> : data.closed ? <DayNote icon="🏥" title={t("clinicClosedDay")} text={data.reason} /> : data.kind === "off" && <DayNote icon="😴" title={t("dayOff")} />}
          <ul className="list">
            {data.slots.map((s) => (
              <li key={s.at} className="slot">
                <div className="item">
                  <b className="stime">{to12(s.time)}</b>
                  {s.booking ? (
                    <div className="who">
                      <b>#{tokenNo(s.booking.number)} {s.booking.name}</b>
                      <small>{s.booking.mobile ?? t("noMobile")} · {t("tk_" + s.booking.status)}</small>
                    </div>
                  ) : s.free ? (
                    <button className="btn sm" onClick={() => { setOpen(open === s.at ? null : s.at); setMsg(null); }}>{t("bookSlot")}</button>
                  ) : (
                    <span className="muted">{t("slotPast")}</span>
                  )}
                  {s.booking?.mobile && <a className="round" href={`tel:${s.booking.mobile}`} aria-label={t("callPatient")} title={t("callPatient")}>📞</a>}
                  {s.booking && (s.booking.status === "waiting" || s.booking.status === "skipped") && (
                    <button className="btn sm ghost" onClick={() => cancel((s.booking as Booking).id)}>✕</button>
                  )}
                </div>
                {open === s.at && (
                  <form onSubmit={(e) => book(e, s.at)} className="inline">
                    <div className="two">
                      <label>{t("name")}<input autoFocus value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={40} required /></label>
                      <label>{t("mobile")}<input inputMode="numeric" value={mobile} onChange={(e) => setMobile(mobileInput(e.target.value))} minLength={10}  required /></label>
                    </div>
                    <label className="check wa-same"><input type="checkbox" checked={onWa} onChange={(e) => setOnWa(e.target.checked)} /><span>{t("sameWa")}</span></label>
                    <p className="hint">{t("accountHint")}</p>
                    <button className="btn full" disabled={busy}>{t("bookSlot")} {to12(s.time)}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {data.slots.length === 0 && data.kind === "weekly" && <DayNote icon="🕒" title={t("noSlots")} />}
          {data.orphans.length > 0 && (
            <>
              <h2>{t("otherBookings")}</h2>
              <ul className="list">
                {data.orphans.map((o) => (
                  <li key={o.id} className="item"><b className="stime">{to12(o.time)}</b><div className="who"><b>#{o.number} {o.name}</b><small>{o.mobile ?? ""} · {t("tk_" + o.status)}</small></div>{o.mobile && <a className="round" href={`tel:${o.mobile}`} aria-label={t("callPatient")} title={t("callPatient")}>📞</a>}</li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}
    </Page>
  );
}
