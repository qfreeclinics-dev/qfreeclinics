import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { translate } from "@/lib/i18n";
import { underMaintenance } from "@/lib/maintenance";
import { maintenance } from "@/lib/maintenanceOps";
import { istParts } from "@/lib/slots";
import { dmy } from "@/lib/time";

export const metadata: Metadata = { title: "Under maintenance" };

export default async function MaintenancePage() {
  await connection(); // read the setting on every visit, never at build time
  const m = await maintenance();
  if (!underMaintenance(m)) redirect("/");
  const back = m.until ? istParts(m.until) : null;
  return (
    <main className="maint" data-maintenance>
      {/* opens the page that was asked for as soon as the work is over */}
      <meta httpEquiv="refresh" content="60" />
      <div className="maint-icon" aria-hidden="true">🛠️</div>
      <h1>{translate("maintTitle")}</h1>
      <p>{translate("maintText")}</p>
      {back && <p><b>{translate("maintBack", { day: dmy(back.day), time: back.time })}</b></p>}
      <p className="hint">{translate("maintSorry")}</p>
    </main>
  );
}
