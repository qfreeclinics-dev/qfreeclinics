"use client";
import Link from "next/link";
import { usePoll } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, Skeleton, useErr } from "./ui";
import PoweredBy from "./PoweredBy";
import type { ClinicView } from "@/lib/types";

/** One doctor, for patients: photo, qualification, specialities, experience, timings, about and how to reach the clinic. */
export default function DoctorProfile({ slug, doctorId }: { slug: string; doctorId: number }) {
  const { t } = useApp();
  const err = useErr();
  const { data, error } = usePoll<ClinicView>(`/api/public/clinic/${slug}`, 60000);
  const back = `/c/${slug}`;
  if (!data) return <Page title={t("dp_title")} back={back}>{error ? <Card><Msg text={err(error)} /></Card> : <Skeleton kind="token" />}</Page>;
  const d = data.doctors.find((x) => x.id === doctorId);
  if (!d) return <Page title={t("dp_title")} back={back}><Card><p>{t("e_NOT_FOUND")}</p></Card></Page>;

  const tags = (d.speciality ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const phones = [...new Set([data.phone, data.phone2, data.landline, data.landline2].filter((x): x is string => Boolean(x)))];
  const place = [data.address, data.district, data.state].filter(Boolean).join(", ") + (data.pincode ? ` - ${data.pincode}` : "");
  const facts: [string, string | null][] = [
    [t("dp_experience"), d.experienceYears !== null ? t("yearsExp", { n: d.experienceYears }) : null],
    [t("dp_languages"), d.languages],
    [t("f_gender"), d.gender ? t("g_" + d.gender) : null],
    [t("dp_fee"), d.fee !== null ? `₹${d.fee}` : null],
    [t("dp_timings"), d.hours || null],
  ];

  return (
    <Page title={t("dp_title")} back={back}>
      <article className="dp">
        <div className="dp-photo">
          {d.photoVersion > 0 ? <img src={`/api/public/doctor/${d.id}/photo?v=${d.photoVersion}`} alt={d.name} /> : <span aria-hidden="true">{d.name.replace(/^dr\.?\s*/i, "").trim().slice(0, 1).toUpperCase()}</span>}
        </div>
        <header className="dp-name">
          <h2>{d.name}</h2>
          {tags[0] && <p>{tags[0]}</p>}
        </header>
        <section>
          {d.qualification && <p className="dp-qual">🎓 {d.qualification}</p>}
          <p className="muted">{data.name}</p>
        </section>
        {tags.length > 0 && (
          <section className="dp-tint">
            <h3>{t("dp_speciality")}</h3>
            <div className="dp-tags">{tags.map((s) => <span key={s}>{s}</span>)}</div>
          </section>
        )}
        {facts.some(([, v]) => v) && (
          <section>
            <dl>{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </section>
        )}
        {d.about && (
          <section className="dp-tint">
            <h3>{t("dp_about")}</h3>
            <p>{d.about}</p>
          </section>
        )}
        {(phones.length > 0 || place) && (
          <section>
            <h3>{t("dp_contact")}</h3>
            {place && <p>📍 {place}</p>}
            {phones.length > 0 && <div className="phones">{phones.map((n) => <a key={n} href={`tel:${n}`}><span aria-hidden="true">📞</span>{n.replace(/^([6-9]\d{4})(\d{5})$/, "$1 $2")}</a>)}</div>}
          </section>
        )}
      </article>
      {data.accepting && d.accepting && <Link className="btn full big" href={`/c/${slug}?doctor=${d.id}`}>{t("cp_book")}</Link>}
      <PoweredBy />
    </Page>
  );
}
