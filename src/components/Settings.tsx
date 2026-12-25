"use client";
import { dmy } from "@/lib/time";
import dynamic from "next/dynamic";
import { STATES } from "@/lib/places";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "./client";
import ContactFields from "./ContactFields";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr, Skeleton } from "./ui";
import LogoutButton from "./LogoutButton";
import type { StaffView } from "@/lib/types";

const OwnerBilling = dynamic(() => import("./BillingView").then((m) => m.OwnerBilling), { loading: () => <Skeleton kind="lines" rows={2} /> });
const LogoUpload = dynamic(() => import("./LogoUpload"), { loading: () => <Skeleton kind="lines" rows={1} /> });
const ClinicShare = dynamic(() => import("./ClinicShare"), { loading: () => <Skeleton kind="lines" rows={1} /> });


export default function Settings({ id }: { id: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [view, setView] = useState<StaffView | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [patientLogin, setPatientLogin] = useState(true);
  const [advance, setAdvance] = useState("14");
  const [msg, setMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const r = await api<StaffView>(`/api/clinic/${id}/queue`);
      if (r.error === "LOGIN_REQUIRED") return router.replace(`/login?next=/clinic/${id}/settings`);
      if (!r.ok) return setMsg(err(r.error));
      const c = r.data.clinic;
      setView(r.data);
      setF({ name: c.name, address: c.address ?? "", district: c.district ?? "", pincode: c.pincode ?? "", state: c.state ?? "", phone: c.phone ?? "", phone2: c.phone2 ?? "", landline: c.landline ?? "", landline2: c.landline2 ?? "", hours_text: c.hours_text ?? "", app_name: r.data.extras?.appName ?? "", specialities: r.data.extras?.specialities ?? "" });
      setPatientLogin(c.patient_login);
      setAdvance(String(c.advance_days ?? 14));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setSaved(false);
    const r = await api<{ field?: string }>(`/api/clinic/${id}/settings`, "POST", { ...f, state: f.state || undefined, patient_login: patientLogin, advance_days: Number(advance) });
    setBusy(false);
    if (r.ok) setSaved(true);
    else setMsg((err(r.error) ?? "") + (r.data.field ? ` (${t("f_" + r.data.field)})` : ""));
  }

  if (!view) return <Page title={t("settings")} tabs={id} back={`/clinic/${id}`}>{msg ? <Msg text={msg} /> : <Skeleton kind="form" />}</Page>;
  if (view.role !== "owner" && view.role !== "super") return <Page title={t("settings")} tabs={id} back={`/clinic/${id}`}><Card><p>{t("ownerOnly")}</p></Card></Page>;
  const c = view.clinic;

  return (
    <Page title={t("settings")} tabs={id} back={`/clinic/${id}`} right={<LogoutButton slug={c.slug} />}>
      <Card title={t("patientLink")}>
        <p className="link">{c.link}</p>
        <button className="btn ghost full" onClick={() => navigator.clipboard?.writeText(c.link)}>{t("copyLink")}</button>
        {c.valid_till && <p className="hint">{t("validTill", { d: dmy(c.valid_till) })}</p>}
        <ClinicShare name={c.name} link={c.link} />
      </Card>

      <Card title={t("logo")}>
        <LogoUpload clinicId={c.id} slug={c.slug} version={c.logo_version} onChange={() => window.location.reload()} />
      </Card>

      <form onSubmit={save}>
        <Card title={t("clinicDetails")}>
          <label>{t("f_name")}<input required value={f.name ?? ""} onChange={set("name")} maxLength={60} /></label>
          <label>{t("f_address")}<textarea rows={3} value={f.address ?? ""} onChange={set("address")} maxLength={120} /></label>
          <label>{t("f_state")}
            <select value={f.state ?? ""} onChange={set("state")}>
              <option value="">{t("selectState")}</option>
              {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label>{t("f_district")}<input value={f.district ?? ""} onChange={set("district")} maxLength={40} /></label>
          <label>{t("f_pincode")}<input inputMode="numeric" value={f.pincode ?? ""} onChange={set("pincode")} pattern="[1-9][0-9]{5}" maxLength={6} /></label>
          <label>{t("f_app_name")}<input value={f.app_name ?? ""} onChange={set("app_name")} maxLength={30} placeholder={f.name} /></label>
          <p className="hint">{t("appNameHint")}</p>
          <label>{t("f_specialities")}<textarea rows={2} value={f.specialities ?? ""} onChange={set("specialities")} maxLength={300} placeholder={t("specialitiesPh")} /></label>
          <ContactFields f={f} set={set} />
          <label>{t("f_hours_text")}<input value={f.hours_text ?? ""} onChange={set("hours_text")} maxLength={80} /></label>
          <label>{t("advanceDaysLabel")}<input inputMode="numeric" value={advance} onChange={(e) => setAdvance(e.target.value.replace(/\D/g, "").slice(0, 2))} /></label>
          <p className="hint">{t("advanceDaysHint")}</p>
          <label className="check">
            <input type="checkbox" checked={patientLogin} onChange={(e) => setPatientLogin(e.target.checked)} />
            <span>{t("patientLoginOn")}<br /><small className="hint">{t("patientLoginHint")}</small></span>
          </label>
          <Msg text={msg} />
          <Msg text={saved ? t("saved") : null} ok />
          <button className="btn full" disabled={busy}>{t("save")}</button>
        </Card>
      </form>

      <OwnerBilling clinicId={id} />

      <Link className="btn ghost full" href={`/clinic/${id}/nurses`}>{t("nursesTitle")}</Link>
    </Page>
  );
}
