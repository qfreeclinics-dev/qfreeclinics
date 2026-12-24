"use client";
import { useRouter } from "next/navigation";
import { api, usePoll } from "./client";
import { useApp } from "./AppProvider";
import { Card, Page } from "./ui";
import LoginBox from "./LoginBox";
import PoweredBy from "./PoweredBy";
import type { ClinicView } from "@/lib/types";

/** The login of one clinic's page. One mobile + OTP form for patients, doctors and nurses: the number tells who it is. */
export default function ClinicLogin({ slug }: { slug: string }) {
  const { t } = useApp();
  const router = useRouter();
  const { data } = usePoll<ClinicView>(`/api/public/clinic/${slug}`, 600000);

  async function done() {
    // staff of this clinic go to their own screen, patients come back to the clinic page
    const me = await api<{ clinics?: { id: number; slug: string }[] }>("/api/me");
    const staff = me.data.clinics?.find((c) => c.slug === slug);
    router.replace(staff ? `/clinic/${staff.id}` : `/c/${slug}`);
  }

  return (
    <Page title={t("login")} back={`/c/${slug}`}>
      <div className="cp-hero cp-small">
        {data && data.logoVersion > 0 ? <img className="cp-logo" src={`/api/public/clinic/${slug}/logo?v=${data.logoVersion}`} alt="" /> : <div className="cp-logo">🏥</div>}
        <h2>{data?.name ?? t("appName")}</h2>
        <div className="cp-roles">
          {[t("cp_patient"), t("cp_doctor"), t("cp_nurse")].map((r) => <span key={r}>{r}</span>)}
        </div>
      </div>
      <Card>
        <p className="hint">{t(data && !data.patientLogin ? "cp_staffOnly" : "cp_loginHint")}</p>
        <LoginBox onDone={done} />
      </Card>
      <PoweredBy />
    </Page>
  );
}
