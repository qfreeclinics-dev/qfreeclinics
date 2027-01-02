"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { ask } from "./ask";
import { homeClinic, leave } from "./home";
import { Card, Msg, Page, Skeleton, useErr } from "./ui";
import { NoticeBell, PatientTabs } from "./PatientNav";
import PoweredBy from "./PoweredBy";

/** The patient's profile: their name (used to fill in bookings), the mobile they logged in with, and logout. */
export default function ProfilePage() {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [me, setMe] = useState<{ mobile: string } | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string | null; ok: boolean } | null>(null);

  useEffect(() => {
    void (async () => {
      setSlug(homeClinic());
      const r = await api<{ mobile: string | null; name?: string | null }>("/api/me");
      if (!r.ok || !r.data.mobile) return router.replace("/login?next=/profile");
      setMe({ mobile: r.data.mobile });
      setName(r.data.name ?? "");
    })();
  }, [router]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api("/api/my/profile", "POST", { name });
    setBusy(false);
    setMsg(r.ok ? { text: t("profileSaved"), ok: true } : { text: err(r.error), ok: false });
  }

  async function logout() {
    if (!(await ask(t("logoutAsk"), { yes: t("logout") }))) return;
    await leave();
  }

  if (!me) return <Page title={t("navProfile")}><Skeleton kind="form" /></Page>;
  return (
    <Page title={t("navProfile")} right={<NoticeBell />} bottom={<PatientTabs slug={slug} on="profile" />}>
      <form onSubmit={save}>
        <Card>
          <label>{t("patientName")}<input value={name} onChange={(e) => { setName(e.target.value); setMsg(null); }} minLength={2} maxLength={40} autoComplete="name" required /></label>
          <label>{t("yourMobile")}<input value={me.mobile} readOnly disabled /></label>
          <Msg text={msg?.text ?? null} ok={msg?.ok} />
          <button className="btn full" disabled={busy}>{t("profileSave")}</button>
        </Card>
      </form>
      <button type="button" className="btn ghost full" onClick={logout}>{t("logout")}</button>
      <PoweredBy />
    </Page>
  );
}
