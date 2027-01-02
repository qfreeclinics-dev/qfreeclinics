"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, dayLabel, usePoll } from "./client";
import { useApp } from "./AppProvider";
import { ask } from "./ask";
import { homeClinic, rememberClinic } from "./home";
import { NoticeBell, PatientTabs } from "./PatientNav";
import { Card, Msg, Page, Skeleton, useErr } from "./ui";
import VisitSheet, { type VisitValues } from "./VisitSheet";
import { useMyVisits } from "./useMyVisits";
import type { ClinicView } from "@/lib/types";
import { addDays, todayIST } from "@/lib/time";

/** The patient's "Next visit" page: book, change the date, cancel, or add one. */
export default function MyNextVisits() {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [slug, setSlug] = useState<string | null>(null);
  const [myName, setMyName] = useState("");
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const { data: clinic } = usePoll<ClinicView>(slug ? `/api/public/clinic/${slug}` : null, 300000);
  const { data, load } = useMyVisits(slug);

  useEffect(() => {
    void (async () => {
      const s = new URLSearchParams(window.location.search).get("c") ?? homeClinic();
      const me = await api<{ mobile: string | null; name?: string | null }>("/api/me");
      if (!me.ok || !me.data.mobile) return router.replace(s ? `/c/${s}/login` : "/login");
      if (!s) return router.replace("/my");
      setSlug(s);
      rememberClinic(s); // opened from a notification: the top bar shows this clinic
      setMyName(me.data.name ?? "");
    })();
  }, [router]);

  async function add(v: VisitValues) {
    const r = await api("/api/my/next-visits", "POST", { clinic: slug, ...v });
    if (!r.ok) return err(r.error);
    setAdding(false);
    await load();
    return null;
  }
  async function change(id: number, dueOn: string) {
    setMsg(null);
    const r = await api("/api/my/next-visits", "PATCH", { id, dueOn });
    if (!r.ok) setMsg(err(r.error));
    setMoving(null);
    await load();
  }
  async function cancel(id: number) {
    if (!(await ask(t("nvConfirmCancel"), { danger: true }))) return;
    setMsg(null);
    const r = await api("/api/my/next-visits", "DELETE", { id });
    if (!r.ok) setMsg(err(r.error));
    await load();
  }

  const today = todayIST();
  const bottom = <PatientTabs slug={slug} on="visits" />;
  if (!clinic || !data) return <Page title={t("nvList")} bottom={bottom}><Skeleton kind="lines" rows={3} /></Page>;
  return (
    <Page title={t("nvList")} right={<NoticeBell />} bottom={bottom}>
      {data.ready && <p className="hint">{t("nvAbout")}</p>}
      {!data.ready && <Card><p>{t("e_FEATURE_OFF")}</p></Card>}
      {data.ready && <button type="button" className="btn full" onClick={() => setAdding(true)}>＋ {t("nvAdd")}</button>}
      {data.ready && !data.visits.length && (
        <section className="card ap-empty">
          <i aria-hidden="true">🗓️</i>
          <h3>{t("nvNone")}</h3>
        </section>
      )}
      {/* the same card as "My appointments" */}
      {data.visits.map((v) => {
        const d = clinic.doctors.find((x) => x.id === v.doctorId);
        // the clinic page shows 15 days at most, and a doctor may open fewer
        const opens = addDays(v.dueOn, -Math.min(d?.advanceDays ?? 14, 14));
        const left = Math.round((Date.parse(v.dueOn) - Date.parse(today)) / 86400000);
        return (
          <section className="card ap" key={v.id}>
            <div className="ap-head">
              <div className="ap-token"><small>{new Date(v.dueOn + "T00:00:00Z").toLocaleString("en-IN", { month: "short", timeZone: "UTC" })}</small><b>{Number(v.dueOn.slice(8))}</b></div>
              <div className="ap-who">
                <b>{d?.name ?? clinic.name}</b>
                <small>{[v.reason, clinic.name].filter(Boolean).join(" · ")}</small>
              </div>
              <span className={"pill " + (v.booked ? "active" : "pending")}>{v.booked ? t("nvBooked") : left === 0 ? t("nvToday") : left === 1 ? t("nvTomorrow") : t("nvInDays", { n: left })}</span>
            </div>
            <div className="ap-when">
              <span>📅 {dayLabel(v.dueOn)}</span>
              {!v.booked && d && opens > today && <span>🔒 {t("nvOpens", { d: dayLabel(opens) })}</span>}
            </div>
            <p className="ap-name">{v.name}</p>
            {moving === v.id && <input type="date" aria-label={t("nvDate")} autoFocus defaultValue={v.dueOn} min={addDays(today, 1)} max={addDays(today, 365)} onChange={(e) => e.target.value && void change(v.id, e.target.value)} />}
            <div className="ap-btns">
              {v.booked ? <Link className="btn ghost" href="/my">{t("myAppointments")}</Link> : <>
                <button type="button" className="btn ghost danger" onClick={() => void cancel(v.id)}>{t("cancel")}</button>
                <button type="button" className="btn ghost" onClick={() => setMoving(moving === v.id ? null : v.id)}>{t("nvChange")}</button>
                {d && opens <= today && <Link className="btn" href={`/c/${slug}?doctor=${d.id}&day=${v.dueOn}&name=${encodeURIComponent(v.name)}`}>{t("nvBook")}</Link>}
              </>}
            </div>
          </section>
        );
      })}
      <Msg text={msg} />
      {adding && <VisitSheet title={t("nvAdd")} doctors={clinic.doctors} askName name={myName} save={t("nvSave")} onSave={add} onClose={() => setAdding(false)} />}
    </Page>
  );
}
