import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getClinicBySlug } from "@/lib/db";
import { translate } from "@/lib/i18n";
import { underMaintenance } from "@/lib/maintenance";
import { maintenance } from "@/lib/maintenanceOps";
import { istParts } from "@/lib/slots";
import { dmy } from "@/lib/time";
import { isSlug } from "@/lib/validate";

export const metadata: Metadata = { title: "Under maintenance" };

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ clinic?: string }> }) {
  await connection(); // read the setting on every visit, never at build time
  const m = await maintenance();
  if (!underMaintenance(m)) redirect("/");
  const back = m.until ? istParts(m.until) : null;
  // the clinic the visitor came for, so that they can still reach it by phone
  const { clinic } = await searchParams;
  const c = typeof clinic === "string" && isSlug(clinic) ? await getClinicBySlug(clinic).catch(() => null) : null;
  const shown = c && c.status !== "pending" ? c : null;
  const phones = shown ? [...new Set([shown.phone, shown.phone2, shown.landline, shown.landline2].filter((x): x is string => Boolean(x)))] : [];
  const place = shown ? [shown.address, shown.district, shown.state].filter(Boolean).join(", ") + (shown.pincode ? ` - ${shown.pincode}` : "") : "";
  return (
    <main className="maint" data-maintenance>
      {/* opens the page that was asked for as soon as the work is over */}
      <meta httpEquiv="refresh" content="60" />
      {shown && (
        <div className="cp-hero">
          {shown.logo_version > 0 ? <img className="cp-logo" src={`/api/public/clinic/${shown.slug}/logo?v=${shown.logo_version}`} alt="" /> : <div className="cp-logo">🏥</div>}
          <h2>{shown.name}</h2>
          {place && <p>📍 {place}</p>}
          {shown.hours_text && <p className="cp-chip">🕒 {shown.hours_text}</p>}
        </div>
      )}
      {phones.length > 0 && (
        <div className="phones">{phones.map((n) => <a key={n} href={`tel:${n}`}><span aria-hidden="true">📞</span>{n.replace(/^([6-9]\d{4})(\d{5})$/, "$1 $2")}</a>)}</div>
      )}
      <div className="maint-icon" aria-hidden="true">🛠️</div>
      <h1>{translate("maintTitle")}</h1>
      <p>{translate("maintText")}</p>
      {back && <p><b>{translate("maintBack", { day: dmy(back.day), time: back.time })}</b></p>}
      <p className="hint">{translate(shown ? "maintSorry" : "maintSorryPlain")}</p>
    </main>
  );
}
