"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Page, Skeleton } from "./ui";

interface Me {
  mobile: string | null;
  isSuper?: boolean;
  clinics?: { id: number; name: string; slug: string; district: string | null; status: string; role: string }[];
}

export default function ClinicHome() {
  const { t } = useApp();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    void (async () => {
      const r = await api<Me>("/api/me");
      if (!r.ok || !r.data.mobile) {
        router.replace("/login?next=/clinic");
        return;
      }
      if (r.data.clinics?.length === 1 && !r.data.isSuper) {
        router.replace(`/clinic/${r.data.clinics[0].id}`);
        return;
      }
      setMe(r.data);
    })();
  }, [router]);

  async function logout() {
    await api("/api/auth/logout", "POST");
    router.replace("/");
  }

  if (!me) return <Page title={t("myClinics")}><Skeleton /></Page>;
  return (
    <Page title={t("myClinics")} back="/">
      {(me.clinics?.length ?? 0) > 1 && <p className="hint">{t("pickClinic")}</p>}
      {me.clinics?.map((c) => (
        <Card key={c.id}>
          <Link className="item" href={`/clinic/${c.id}`}>
            <div className="who">
              <b>{c.name}</b>
              <small>{[t("role_" + c.role), c.district].filter(Boolean).join(" · ")}</small>
            </div>
            {c.status !== "active" && <span className={"pill " + c.status}>{t("st_" + c.status)}</span>}
          </Link>
          <div className="clinicacts">
            <Link className="btn sm" href={`/clinic/${c.id}`}>{t("tab_queue")}</Link>
            {c.role !== "doctor" && <Link className="btn sm ghost" href={`/clinic/${c.id}/schedule`}>{t("appointments")}</Link>}
            <Link className="btn sm ghost" href={`/clinic/${c.id}/leave`}>{t("leaveTab")}</Link>
          </div>
        </Card>
      ))}
      {!me.clinics?.length && <Card><p>{t("noClinic")}</p></Card>}
      {me.isSuper && <Link className="btn full" href="/admin">{t("adminPanel")}</Link>}
      <Link className="btn ghost full" href="/my">{t("myAppointments")}</Link>
      <button className="btn ghost full" onClick={logout}>{t("logout")}</button>
    </Page>
  );
}
