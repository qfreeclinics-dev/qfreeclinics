"use client";
import GenderSelect from "./GenderSelect";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, dayLabel, weekdayName } from "./client";
import { useApp } from "./AppProvider";
import { STAFF_BOOK_DAYS } from "@/lib/leave";
import { Card, Msg, Page, useErr, Skeleton } from "./ui";
import { ask } from "./ask";
import DoctorNurses from "./DoctorNurses";
import DoctorPhoto from "./DoctorPhoto";
import { dayKind, weekdayOf } from "@/lib/slots";
import { addDays } from "@/lib/time";
import type { DayRow, DoctorRow, HourRow } from "@/lib/types";
import { mobileInput } from "@/lib/validate";

type Win = { start: string; end: string };
const cut = (t: string) => t.slice(0, 5);
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** How many slots a day's time windows make with this many minutes per patient. */
const slotCount = (wins: Win[], mins: number) => wins.reduce((n, w) => n + Math.max(0, Math.floor((toMin(w.end) - toMin(w.start)) / mins)), 0);

/** One doctor: details, weekly timetable, and a calendar for leaves and special days. */
export default function DoctorEditor({ id, did }: { id: string; did: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const base = `/api/clinic/${id}/doctors/${did}`;
  const [doc, setDoc] = useState<DoctorRow | null>(null);
  const [hours, setHours] = useState<HourRow[]>([]);
  const [days, setDays] = useState<DayRow[]>([]);
  const [today, setToday] = useState("");
  const [self, setSelf] = useState(false); // a doctor editing their own timetable
  const [f, setF] = useState({ gender: "", name: "", speciality: "", qualification: "", exp: "", fee: "", languages: "", about: "", mobile: "", consult: "10", perDay: "40" });
  const [week, setWeek] = useState<Record<number, Win[]>>({});
  const [pick, setPick] = useState<string | null>(null);
  const [custom, setCustom] = useState<Win[]>([{ start: "09:00", end: "13:00" }]);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [month, setMonth] = useState(0); // months after this one
  const [added, setAdded] = useState(false); // just came from "Add doctor": say so and point at what is next
  useEffect(() => setAdded(new URLSearchParams(window.location.search).get("added") === "1"), []);
  const goTo = (section: string) => document.getElementById(section)?.scrollIntoView({ behavior: "smooth" });
  const [closed, setClosed] = useState<{ day: string; reason: string | null }[]>([]);
  const load = useCallback(async () => {
    void api<{ days: { day: string; reason: string | null }[] }>(`/api/clinic/${id}/closed`).then((c) => c.ok && setClosed(c.data.days));
    const r = await api<{ doctor: DoctorRow; hours: HourRow[]; days: DayRow[]; today: string; self: boolean }>(base);
    if (r.error === "LOGIN_REQUIRED") return router.replace(`/login?next=/clinic/${id}/doctors/${did}`);
    if (!r.ok) return setMsg(err(r.error));
    const d = r.data.doctor;
    setDoc(d);
    setHours(r.data.hours);
    setDays(r.data.days);
    setToday(r.data.today);
    setSelf(r.data.self);
    setF({ gender: d.gender ?? "", name: d.name, speciality: d.speciality ?? "", qualification: d.qualification ?? "", exp: d.experience_years === null ? "" : String(d.experience_years), fee: d.fee === null ? "" : String(d.fee), languages: d.languages ?? "", about: d.about ?? "", mobile: d.mobile ?? "", consult: String(d.consult_minutes), perDay: String(d.max_per_day) });
    const w: Record<number, Win[]> = {};
    for (const h of r.data.hours) (w[h.weekday] ??= []).push({ start: cut(h.start_time), end: cut(h.end_time) });
    setWeek(w);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, id, did, router]);
  useEffect(() => { void load(); }, [load]);

  const say = (e: string | null, ok: string | null = null) => { setMsg(e); setOkMsg(ok); };

  async function saveDetails(e: FormEvent) {
    e.preventDefault();
    say(null);
    const r = await api<{ field?: string }>(base, "POST", {
      ...(f.gender ? { gender: f.gender } : {}), name: f.name, speciality: f.speciality, qualification: f.qualification, experience_years: f.exp === "" ? null : Number(f.exp), fee: f.fee === "" ? null : Number(f.fee), languages: f.languages, about: f.about, mobile: f.mobile, consult_minutes: Number(f.consult), max_per_day: Number(f.perDay),
    });
    if (r.ok) say(null, t("saved"));
    else say((err(r.error) ?? "") + (r.data.field ? ` (${t("f_" + r.data.field)})` : ""));
    void load();
  }

  async function saveWeek() {
    say(null);
    const rows = Object.entries(week).flatMap(([w, list]) => list.map((x) => ({ weekday: Number(w), start: x.start, end: x.end })));
    const r = await api(base, "POST", { hours: rows });
    say(r.ok ? null : t("badHours"), r.ok ? t("saved") : null);
    void load();
  }

  const setWin = (wd: number, i: number, k: keyof Win, v: string) =>
    setWeek({ ...week, [wd]: (week[wd] ?? []).map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  const addWin = (wd: number) => setWeek({ ...week, [wd]: [...(week[wd] ?? []), (week[wd] ?? []).length ? { start: "17:00", end: "20:00" } : { start: "09:00", end: "13:00" }] });
  const delWin = (wd: number, i: number) => setWeek({ ...week, [wd]: (week[wd] ?? []).filter((_, j) => j !== i) });

  async function setDayMode(mode: "leave" | "custom" | "reset") {
    if (!pick) return;
    say(null);
    const r = await api<{ affected?: number }>(`${base}/day`, "POST", { day: pick, mode, windows: custom, note });
    if (!r.ok) say(t("badHours"));
    else say(null, r.data.affected ? t("daySavedAffected", { n: r.data.affected }) : t("saved"));
    void load();
  }

  async function removeDay(day: string) {
    if (!(await ask(t("confirmRemoveDay", { d: dayLabel(day) }), { yes: t("removeDay"), danger: true }))) return;
    say(null);
    const r = await api(`${base}/day`, "POST", { day, mode: "reset" });
    say(r.ok ? null : err(r.error), r.ok ? t("saved") : null);
    if (pick === day) setPick(null);
    void load();
  }

  async function remove() {
    if (!(await ask(t("confirmDeleteDoctor"), { yes: t("deleteDoctor"), danger: true }))) return;
    const r = await api(base, "DELETE");
    if (r.ok) router.replace(`/clinic/${id}/doctors`);
    else say(err(r.error));
  }

  if (!doc) return <Page title={t("doctors")} tabs={id} back={`/clinic/${id}/doctors`}>{msg ? <Msg text={msg} /> : <Skeleton kind="form" />}</Page>;

  // Calendar: one month at a time, up to as far as the desk can book
  const lastDay = addDays(today, STAFF_BOOK_DAYS);
  const shown = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + month, 1));
  const first = shown.toISOString().slice(0, 10);
  const length = new Date(Date.UTC(shown.getUTCFullYear(), shown.getUTCMonth() + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array<null>(weekdayOf(first)).fill(null), ...Array.from({ length }, (_, i) => addDays(first, i))];
  const special = [...new Set(days.filter((d) => d.day >= today).map((d) => d.day))].sort().map((day) => {
    const rows = days.filter((d) => d.day === day);
    const leave = rows.some((d) => d.kind === "leave");
    const times = rows.filter((d) => d.kind === "custom").map((d) => `${cut(d.start_time as string)}–${cut(d.end_time as string)}`).sort().join(", ");
    return { day, leave, text: leave ? t("k_leave") : times, note: rows.find((d) => d.note)?.note };
  });

  return (
    <Page title={doc.name} tabs={id} back={self ? `/clinic/${id}` : `/clinic/${id}/doctors`}>
      {added && (
        <Card tone="ok">
          <p className="okmsg" role="status">✅ {t("doctorAdded", { doctor: doc.name })}</p>
          <p>{t("doctorAddedNext")}</p>
          <div className="two">
            <button type="button" className="btn" onClick={() => goTo("hours")}>🕒 {t("weeklyHours")}</button>
            <button type="button" className="btn ghost" onClick={() => goTo("nurses")}>👩‍⚕️ {t("nursesTitle")}</button>
          </div>
        </Card>
      )}
      {!doc.active && <Card tone="warn"><p>{t("inactiveDoctorHint")}</p></Card>}
      <form onSubmit={saveDetails}>
        <Card title={t("doctorDetails")}>
          <DoctorPhoto clinicId={id} doctorId={doc.id} name={doc.name} version={doc.photo_version ?? 0} onChange={() => void load()} />
          {!self && <label>{t("f_doctor")}<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} /></label>}
          <GenderSelect value={f.gender ?? ""} onChange={(v) => setF({ ...f, gender: v })} />
          <label>{t("f_speciality")}<input value={f.speciality} onChange={(e) => setF({ ...f, speciality: e.target.value })} maxLength={120} placeholder={t("dp_specialityEx")} /></label>
          <label>{t("f_qualification")}<input value={f.qualification} onChange={(e) => setF({ ...f, qualification: e.target.value })} maxLength={80} placeholder="MBBS, MD" /></label>
          <div className="two">
            <label>{t("f_experience_years")}<input inputMode="numeric" maxLength={2} value={f.exp} onChange={(e) => setF({ ...f, exp: e.target.value.replace(/\D/g, "").slice(0, 2) })} /></label>
            {!self && <label>{t("f_fee")}<input inputMode="numeric" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></label>}
          </div>
          <label>{t("f_languages")}<input value={f.languages} onChange={(e) => setF({ ...f, languages: e.target.value })} maxLength={60} placeholder="Tamil, English" /></label>
          <label>{t("f_about")}<textarea rows={4} value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} maxLength={300} /></label>
          {!self && <label>{t("f_doctor_mobile")}<input inputMode="numeric" value={f.mobile} onChange={(e) => setF({ ...f, mobile: mobileInput(e.target.value) })} /></label>}
          {!self && <p className="hint">{t("doctorLoginHint")}</p>}
          <div className="two">
            <label>{t("f_consult_minutes")}<input inputMode="numeric" value={f.consult} onChange={(e) => setF({ ...f, consult: e.target.value })} /></label>
            <label>{t("f_max_per_day")}<input inputMode="numeric" value={f.perDay} onChange={(e) => setF({ ...f, perDay: e.target.value })} /></label>
          </div>
          <p className="hint">{t("consultHint")}</p>
          <button className="btn full">{t("save")}</button>
        </Card>
      </form>
      <Msg text={msg} />
      <Msg text={okMsg} ok />

      {!self && <div id="nurses" className="cp-anchor"><DoctorNurses clinicId={id} doctorId={doc.id} /></div>}

      <div id="hours" className="cp-anchor">
      <Card title={t("weeklyHours")}>
        <p className="hint">{t("breakHint")}</p>
        {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
          const list = week[wd] ?? [];
          return (
            <div key={wd} className={"wk" + (list.length ? "" : " off")}>
              <div className="wk-head">
                <b>{weekdayName(wd)}</b>
                <small>{list.length ? t("slotsPerDay", { n: slotCount(list, Number(f.consult) || 10) }) : t("dayOff")}</small>
                {list.length < 4 && <button type="button" className="btn sm ghost wk-add" onClick={() => addWin(wd)}>＋ {t("addTime")}</button>}
              </div>
              {list.map((w, i) => (
                <div key={i} className="win">
                  <input type="time" value={w.start} onChange={(e) => setWin(wd, i, "start", e.target.value)} />
                  <span>–</span>
                  <input type="time" value={w.end} onChange={(e) => setWin(wd, i, "end", e.target.value)} />
                  <button type="button" className="btn sm ghost" onClick={() => delWin(wd, i)} aria-label={t("removeTime")}>✕</button>
                </div>
              ))}
            </div>
          );
        })}
        <button className="btn full" onClick={saveWeek}>{t("saveHours")}</button>
      </Card>
      </div>

      <Card title={t("calendar")}>
        <div className="monthbar">
          <button type="button" className="btn sm ghost" disabled={month === 0} onClick={() => { setMonth(month - 1); setPick(null); }} aria-label="previous month">‹</button>
          <b>{shown.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</b>
          <button type="button" className="btn sm ghost" disabled={addDays(first, length) > lastDay} onClick={() => { setMonth(month + 1); setPick(null); }} aria-label="next month">›</button>
        </div>
        <div className="cal head">{[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i}>{weekdayName(i)}</span>)}</div>
        <div className="cal">
          {cells.map((d, i) => {
            if (!d) return <span key={"b" + i} />;
            const past = d < today || d > lastDay;
            const k = dayKind(d, hours, days);
            return (
              <button key={d} disabled={past} className={`cd ${closed.some((c) => c.day === d) ? "closedday" : k}${pick === d ? " sel" : ""}`} onClick={() => {
                setPick(d); setOkMsg(null); setMsg(null);
                const cs = days.filter((x) => x.day === d && x.kind === "custom");
                const wk = hours.filter((h) => h.weekday === weekdayOf(d));
                setCustom((cs.length ? cs.map((x) => ({ start: cut(x.start_time as string), end: cut(x.end_time as string) })) : wk.length ? wk.map((h) => ({ start: cut(h.start_time), end: cut(h.end_time) })) : [{ start: "09:00", end: "13:00" }]).slice(0, 4));
                setNote(days.find((x) => x.day === d)?.note ?? "");
              }}>
                {Number(d.slice(8))}
              </button>
            );
          })}
        </div>
        <p className="legend"><span><i className="cd weekly" />{t("k_weekly")}</span> <span><i className="cd custom" />{t("k_custom")}</span> <span><i className="cd leave" />{t("k_leave")}</span> <span><i className="cd off" />{t("k_off")}</span> <span><i className="cd closedday" />{t("clinicClosedDay")}</span></p>
        {pick && (
          <div className="inline">
            <p><b>{dayLabel(pick)}</b> · {t("k_" + dayKind(pick, hours, days))}</p>
            {closed.filter((c) => c.day === pick).map((c) => <p key={c.day} className="hint">🏥 {t("clinicClosedDay")}{c.reason ? ` · ${c.reason}` : ""}</p>)}
            {custom.map((w, i) => (
              <div key={i} className="win">
                <input type="time" value={w.start} onChange={(e) => setCustom(custom.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                <span>–</span>
                <input type="time" value={w.end} onChange={(e) => setCustom(custom.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                {custom.length > 1 && <button type="button" className="btn sm ghost" onClick={() => setCustom(custom.filter((_, j) => j !== i))}>✕</button>}
              </div>
            ))}
            {custom.length < 4 && <button type="button" className="btn sm ghost" onClick={() => setCustom([...custom, { start: "17:00", end: "20:00" }])}>＋</button>}
            <label>{t("note")}<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} /></label>
            <div className="two">
              <button className="btn" onClick={() => setDayMode("custom")}>{t("setCustomHours")}</button>
              {self ? <Link className="btn ghost" href={`/clinic/${id}/leave`}>🏖 {t("requestLeave")}</Link> : <button className="btn ghost" onClick={() => setDayMode("leave")}>🏖 {t("markLeave")}</button>}
            </div>
            {days.some((d) => d.day === pick) && !(self && dayKind(pick, hours, days) === "leave") && <button className="btn ghost full" onClick={() => setDayMode("reset")}>{t("resetDay")}</button>}
            <p className="hint">{self ? t("leaveSelfHint") : t("leaveHint")}</p>
          </div>
        )}
        {special.length > 0 && (
          <div className="special">
            <h3>{t("specialDays")}</h3>
            {special.map((x) => (
              <div key={x.day} className="special-row">
                <div>
                  <b>{dayLabel(x.day)}</b>
                  <small>{x.leave ? "🏖 " : "🕒 "}{x.text}{x.note ? ` · ${x.note}` : ""}</small>
                </div>
                {!(self && x.leave) && <button type="button" className="btn sm ghost danger" onClick={() => removeDay(x.day)}>{t("removeDay")}</button>}
              </div>
            ))}
          </div>
        )}
      </Card>

      {!self && <button className="btn ghost full danger" onClick={remove}>{t("deleteDoctor")}</button>}
    </Page>
  );
}
