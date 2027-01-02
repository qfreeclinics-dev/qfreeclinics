"use client";
import DateInput from "./DateInput";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr, Skeleton } from "./ui";
import { ownerWhatsApp } from "./ownerMessage";
import { ask } from "./ask";
import ContactFields from "./ContactFields";
import TvSettings from "./TvSettings";
import { STATES } from "@/lib/places";
import type { ClinicRow } from "@/lib/types";
import type { ClinicState } from "@/lib/plan";
import { mobileInput } from "@/lib/validate";

const ClinicShare = dynamic(() => import("./ClinicShare"), { loading: () => <Skeleton kind="lines" rows={1} /> });
const LogoUpload = dynamic(() => import("./LogoUpload"), { loading: () => <Skeleton kind="lines" rows={1} /> });
const BillingAdmin = dynamic(() => import("./BillingAdmin"), { loading: () => <Skeleton kind="lines" rows={2} /> });

type Full = Omit<ClinicRow, "state"> & { link: string; state: ClinicState; stateName: string | null; daysLeft: number | null };

/** One clinic for the super admin: plan and dates, owner number, limits, details, hold, delete and restore. */
export default function AdminClinic({ id }: { id: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const isNew = useSearchParams().get("new") === "1";
  const [c, setC] = useState<Full | null>(null);
  const [today, setToday] = useState("");
  const [f, setF] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<"demo" | "paid">("paid");
  const [owner, setOwner] = useState("");
  const [patientLogin, setPatientLogin] = useState(true);
  const [visits, setVisits] = useState(true); // "Next visit" for this clinic
  const [direct, setDirect] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ clinic: Full; today: string; appName: string; directBooking: boolean; nextVisit: boolean }>(`/api/admin/clinics/${id}`);
    if (r.error === "LOGIN_REQUIRED") return router.replace("/admin");
    if (!r.ok) return setMsg(err(r.error));
    const x = r.data.clinic;
    setC(x);
    setToday(r.data.today);
    setPlan(x.plan);
    setOwner(x.owner_mobile);
    setPatientLogin(x.patient_login);
    setDirect(r.data.directBooking);
    setVisits(r.data.nextVisit);
    setF({ name: x.name, address: x.address ?? "", district: x.district ?? "", pincode: x.pincode ?? "", state: x.stateName ?? "", phone: x.phone ?? "", phone2: x.phone2 ?? "", landline: x.landline ?? "", landline2: x.landline2 ?? "", from: x.valid_from ?? "", till: x.valid_till ?? "", md: String(x.max_doctors), mn: String(x.max_nurses), app_name: r.data.appName });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, router]);
  useEffect(() => { void load(); }, [load]);

  async function post(body: Record<string, unknown>, done: string) {
    setMsg(null); setOk(null);
    const r = await api<{ field?: string; inactiveDoctors?: number; inactiveNurses?: number }>(`/api/admin/clinics/${id}`, "POST", body);
    if (!r.ok) setMsg((err(r.error) ?? "") + (r.data.field ? ` (${t("f_" + r.data.field)})` : ""));
    else setOk(r.data.inactiveDoctors !== undefined ? t("limitsSaved", { d: r.data.inactiveDoctors, n: r.data.inactiveNurses ?? 0 }) : done);
    void load();
  }

  if (!c) return <Page title={t("adminTitle")} back="/admin">{msg ? <Msg text={msg} /> : <Skeleton kind="form" />}</Page>;
  const deleted = c.state === "deleted";
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <Page title={c.name} back="/admin">
      {isNew && (
        <Card tone="ok">
          <p>{t("clinicCreated")}</p>
          <a className="btn full wa" href={ownerWhatsApp(t, c.name, c.link, c.owner_mobile)} target="_blank" rel="noreferrer">{t("waToOwner")}</a>
        </Card>
      )}
      <Card>
        <p><span className={"sbadge " + c.state}>{t("cs_" + c.state)}</span> {c.daysLeft !== null && c.daysLeft >= 0 && c.state !== "deleted" ? t("daysLeft", { n: c.daysLeft }) : ""}</p>
        <p className="hint">{t("ownerLine", { m: c.owner_mobile })}</p>
        {c.state === "nosub" && <p className="hint">{t("nosubHint")}</p>}
        <div className="two">
          <a className="btn sm ghost" href={`/c/${c.slug}`} target="_blank" rel="noreferrer">{t("openClinicPage")}</a>
          <Link className="btn sm ghost" href={`/clinic/${c.id}`}>{t("openStaffScreen")}</Link>
        </div>
      </Card>
      <Msg text={msg} />
      <Msg text={ok} ok />

      {deleted ? (
        <Card tone="warn">
          <p>{t("deletedHint")}</p>
          <button className="btn full" onClick={() => post({ action: "restore" }, t("restored"))}>{t("restoreClinic")}</button>
        </Card>
      ) : (
        <>
          <Card title={t("shareLink")}><ClinicShare name={c.name} link={c.link} ownerMobile={c.owner_mobile} /></Card>

          <Card title={t("demoTitle")}>
            <label className="check"><input type="checkbox" checked={plan === "demo"} onChange={(e) => setPlan(e.target.checked ? "demo" : "paid")} /> {t("demoToggle")}</label>
            <p className="hint">{t(plan === "demo" ? "demoOnHint" : "demoOffHint")}</p>
            {plan === "demo" && (
              <div className="two">
                <label>{t("fromDate")}<DateInput required value={f.from ?? ""} onChange={set("from")} /></label>
                <label>{t("toDate")}<DateInput required value={f.till ?? ""} onChange={set("till")} /></label>
              </div>
            )}
            <button data-check className="btn full" onClick={() => post(plan === "demo" ? { plan, validFrom: f.from, validTill: f.till } : { plan, validFrom: null, validTill: null }, t("saved"))}>{t("save")}</button>
          </Card>

          <BillingAdmin clinicId={c.id} today={today} />

          <TvSettings clinicId={c.id} slug={c.slug} />

          <Card title={t("changeOwner")}>
            <p className="hint">{t("changeOwnerHint")}</p>
            <label>{t("ownerMobile")}<input required inputMode="numeric" value={owner} onChange={(e) => setOwner(mobileInput(e.target.value))} minLength={10} /></label>
            <button className="btn full" data-check disabled={owner === c.owner_mobile} onClick={async () => (await ask(t("confirmOwner", { a: c.owner_mobile, b: owner }), { yes: t("changeOwner") })) && post({ ownerMobile: owner }, t("ownerChanged"))}>{t("changeOwner")}</button>
          </Card>

          <Card title={t("planLimits")}>
            <div className="two">
              <label>{t("maxDoctors")}<input inputMode="numeric" value={f.md ?? ""} onChange={set("md")} /></label>
              <label>{t("maxNurses")}<input inputMode="numeric" value={f.mn ?? ""} onChange={set("mn")} /></label>
            </div>
            <button className="btn full" onClick={() => post({ max_doctors: Number(f.md), max_nurses: Number(f.mn) }, t("saved"))}>{t("saveLimits")}</button>
          </Card>

          <Card title={t("appAndBooking")}>
            <label>{t("f_app_name")}<input value={f.app_name ?? ""} onChange={set("app_name")} maxLength={30} placeholder={c.name} /></label>
            <p className="hint">{t("appNameHint")}</p>
            <label className="check">
              <input type="checkbox" checked={patientLogin} onChange={(e) => setPatientLogin(e.target.checked)} />
              <span>{t("patientLoginOn")}<br /><small className="hint">{t("patientLoginHint")}</small></span>
            </label>
            <label className="check">
              <input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} />
              <span>{t("directBookingOn")}<br /><small className="hint">{t("directBookingHint")}</small></span>
            </label>
            <label className="check">
              <input type="checkbox" checked={visits} onChange={(e) => setVisits(e.target.checked)} />
              <span>{t("nvList")}<br /><small className="hint">{t("nvAdminHint")}</small></span>
            </label>
            <button className="btn full" onClick={() => post({ app_name: f.app_name ?? "", patient_login: patientLogin, directBooking: direct, nextVisit: visits }, t("saved"))}>{t("save")}</button>
          </Card>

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
            <ContactFields f={f} set={set} />
            <button data-check className="btn full" onClick={() => post({ name: f.name, address: f.address, district: f.district, pincode: f.pincode, state: f.state || undefined, phone: f.phone, phone2: f.phone2, landline: f.landline, landline2: f.landline2 }, t("saved"))}>{t("save")}</button>
          </Card>

          <Card title={t("logo")}>
            <LogoUpload clinicId={c.id} slug={c.slug} version={c.logo_version} onChange={() => void load()} />
          </Card>

          <Card title={t("holdDelete")}>
            {c.status === "suspended" ? (
              <>
                <p className="hint">{t("holdOnHint")}</p>
                <button className="btn full" onClick={() => post({ action: "resume" }, t("resumed"))}>{t("resumeClinic")}</button>
              </>
            ) : (
              <>
                <p className="hint">{t("holdHint")}</p>
                <button className="btn ghost full" onClick={async () => (await ask(t("confirmHold"), { yes: t("holdClinic"), danger: true })) && post({ action: "hold" }, t("heldOk"))}>{t("holdClinic")}</button>
              </>
            )}
            <p className="hint">{t("deleteHint")}</p>
            <button className="btn ghost full danger" onClick={async () => (await ask(t("confirmDeleteClinic", { name: c.name }), { yes: t("deleteClinic"), danger: true })) && post({ action: "delete" }, t("deletedOk"))}>{t("deleteClinic")}</button>
          </Card>
        </>
      )}
    </Page>
  );
}
