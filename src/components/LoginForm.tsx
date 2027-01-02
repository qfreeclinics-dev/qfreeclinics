"use client";
import BrandLogo from "./BrandLogo";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, ClinicMark, Page, useBrand } from "./ui";
import LoginBox from "./LoginBox";
import PoweredBy from "./PoweredBy";
import { homeClinic } from "./home";

interface Me {
  isSuper?: boolean;
  clinics?: unknown[];
}

/** `/login` is for patients, doctors and nurses; `/owner` for clinic owners; `/admin` (with `onDone`) for the super admin. */
export default function LoginForm({ owner = false, onDone }: { owner?: boolean; onDone?: () => void }) {
  const { t } = useApp();
  const router = useRouter();
  const admin = Boolean(onDone);
  const brand = useBrand();

  // already logged in: the owner goes straight to the clinic
  useEffect(() => {
    if (owner) void api<{ mobile: string | null }>("/api/me").then((r) => r.ok && r.data.mobile && router.replace("/clinic"));
  }, [owner, router]);

  async function done() {
    if (onDone) return onDone();
    // Where to go: a page that asked for the login, else the clinic screen for staff, else the patient's own page.
    const next = new URLSearchParams(window.location.search).get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) {
      router.replace(next);
      return;
    }
    const me = await api<Me>("/api/me");
    router.replace(me.data.isSuper || me.data.clinics?.length ? "/clinic" : "/my");
  }

  return (
    <Page title={t(admin ? "adminLogin" : owner ? "ownerLogin" : "login")} back={brand ? `/c/${brand.slug}` : "/"}>
      {brand ? <div className="login-own"><ClinicMark brand={brand} className="logo own" /><h2>{brand.name}</h2></div> : brand === null && <BrandLogo />}
      <Card>
        <LoginBox onDone={done} admin={admin} clinic={admin ? null : homeClinic()} />
      </Card>
      {brand && <PoweredBy />}
    </Page>
  );
}
