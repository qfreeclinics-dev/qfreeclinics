"use client";
import GenderSelect from "./GenderSelect";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr } from "./ui";
import type { DoctorRow } from "@/lib/types";
import { mobileInput } from "@/lib/validate";

export default function Doctors({ id }: { id: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [list, setList] = useState<DoctorRow[] | null>(null);
  const [max, setMax] = useState(0);
  const [removed, setRemoved] = useState<{ id: number; name: string; speciality: string | null }[]>([]);
  const [f, setF] = useState({ gender: "", name: "", speciality: "", qualification: "", exp: "", fee: "", languages: "", about: "", mobile: "", consult: "10", perDay: "40" });
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ doctors: DoctorRow[]; removed: { id: number; name: string; speciality: string | null }[]; maxDoctors: number }>(`/api/clinic/${id}/doctors`);
    if (r.error === "LOGIN_REQUIRED") return router.replace(`/login?next=/clinic/${id}/doctors`);
    if (!r.ok) return setMsg(err(r.error));
    setList(r.data.doctors);
    setRemoved(r.data.removed);
    setMax(r.data.maxDoctors);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, router]);
  useEffect(() => { void load(); }, [load]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const r = await api<{ id?: number; field?: string }>(`/api/clinic/${id}/doctors`, "POST", {
      gender: f.gender, name: f.name, speciality: f.speciality, qualification: f.qualification, experience_years: f.exp === "" ? null : Number(f.exp), fee: f.fee === "" ? null : Number(f.fee),
      languages: f.languages, about: f.about, mobile: f.mobile, consult_minutes: Number(f.consult), max_per_day: Number(f.perDay),
    });
    if (r.ok && r.data.id) router.push(`/clinic/${id}/doctors/${r.data.id}?added=1`);
    else setMsg((err(r.error) ?? "") + (r.data.field ? ` (${t("f_" + r.data.field)})` : ""));
  }

  async function restore(doctorId: number) {
    setMsg(null);
    const r = await api(`/api/clinic/${id}/doctors`, "POST", { restore: doctorId });
    if (!r.ok) setMsg(err(r.error));
    void load();
  }

  const full = list !== null && list.length >= max;
  const active = list?.filter((d) => d.active) ?? [];
  const overLimit = list?.filter((d) => !d.active) ?? [];
  return (
    <Page title={t("doctors")} tabs={id} back={`/clinic/${id}`}>
      <Card>
        <p><b>{t("doctorsUsed", { n: active.length, m: max })}</b></p>
        {full && <p className="hint">{t("limitFullHint")}</p>}
      </Card>
      {active.map((d) => (
        <Card key={d.id}>
          <Link className="item" href={`/clinic/${id}/doctors/${d.id}`}>
            <div className="who">
              <b>{d.name}</b>
              <small>{d.gender ? t("g_" + d.gender) + " · " : ""}{d.speciality ?? "-"} · {t("minPerPatient", { n: d.consult_minutes })} · {t("maxPerDayN", { n: d.max_per_day })}</small>
              <small>{d.mobile ? `🔑 ${t("doctorLogin")}: ${d.mobile}` : t("noDoctorLogin")}</small>
            </div>
            <span className="pill active">{t("st_active")}</span>
          </Link>
        </Card>
      ))}
      {!full && (
        <form onSubmit={add}>
          <Card title={t("addDoctor")}>
            <label>{t("f_doctor")}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} minLength={2} maxLength={60} required /></label>
            <GenderSelect value={f.gender} onChange={(v) => setF({ ...f, gender: v })} />
            <label>{t("f_speciality")}<input value={f.speciality} onChange={(e) => setF({ ...f, speciality: e.target.value })} maxLength={120} placeholder={t("dp_specialityEx")} /></label>
            <label>{t("f_qualification")}<input value={f.qualification} onChange={(e) => setF({ ...f, qualification: e.target.value })} maxLength={80} placeholder="MBBS, MD" /></label>
            <div className="two">
              <label>{t("f_experience_years")}<input inputMode="numeric" maxLength={2} value={f.exp} onChange={(e) => setF({ ...f, exp: e.target.value.replace(/\D/g, "").slice(0, 2) })} /></label>
              <label>{t("f_fee")}<input inputMode="numeric" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></label>
            </div>
            <label>{t("f_languages")}<input value={f.languages} onChange={(e) => setF({ ...f, languages: e.target.value })} maxLength={60} placeholder="Tamil, English" /></label>
            <label>{t("f_about")}<textarea rows={4} value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} maxLength={300} /></label>
            <label>{t("f_doctor_mobile")}<input inputMode="numeric" value={f.mobile} onChange={(e) => setF({ ...f, mobile: mobileInput(e.target.value) })} /></label>
            <p className="hint">{t("doctorLoginHint")}</p>
            <div className="two">
              <label>{t("f_consult_minutes")}<input inputMode="numeric" value={f.consult} onChange={(e) => setF({ ...f, consult: e.target.value })} /></label>
              <label>{t("f_max_per_day")}<input inputMode="numeric" value={f.perDay} onChange={(e) => setF({ ...f, perDay: e.target.value })} /></label>
            </div>
            <p className="hint">{t("addDoctorNext")}</p>
            <Msg text={msg} />
            <button className="btn full">{t("addDoctor")}</button>
          </Card>
        </form>
      )}
      {full && <Msg text={msg} />}
      {(removed.length > 0 || overLimit.length > 0) && (
        <Card title={t("removedDoctors")}>
          <ul className="list">
            {overLimit.map((d) => (
              <li className="item" key={d.id}>
                <Link className="who" href={`/clinic/${id}/doctors/${d.id}`}>
                  <b>{d.name}</b>
                  <small>{t("overLimit")}</small>
                </Link>
              </li>
            ))}
            {removed.map((d) => (
              <li className="item" key={d.id}>
                <div className="who">
                  <b>{d.name}</b>
                  <small>{d.speciality ?? "-"}</small>
                </div>
                <button type="button" className="btn sm ghost" disabled={full} onClick={() => restore(d.id)}>{t("restoreDoctor")}</button>
              </li>
            ))}
          </ul>
          {overLimit.length > 0 && <p className="hint">{t("inactiveDoctorHint")}</p>}
          {full && removed.length > 0 && <p className="hint">{t("restoreFullHint")}</p>}
        </Card>
      )}
    </Page>
  );
}
