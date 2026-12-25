"use client";
import BrandLogo from "./BrandLogo";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Page } from "./ui";
import LoginBox from "./LoginBox";
import { homeClinic } from "./home";

interface Me {
  isSuper?: boolean;
  clinics?: unknown[];
}

export default function LoginForm() {
  const { t } = useApp();
  const router = useRouter();
  const [admin, setAdmin] = useState(false);
  useEffect(() => setAdmin(/^\/admin(\/|$)/.test(new URLSearchParams(window.location.search).get("next") ?? "")), []);

  async function done() {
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
    <Page title={t(admin ? "adminLogin" : "login")} back="/">
      <BrandLogo />
      <Card>
        <LoginBox onDone={done} admin={admin} clinic={admin ? null : homeClinic()} />
      </Card>
    </Page>
  );
}
