"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr } from "./ui";
import { mobileInput } from "@/lib/validate";

/** Create a clinic with the least needed: name, owner's mobile and the doctor / nurse limits. The owner adds the rest in Settings. */
export default function AdminNew() {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [f, setF] = useState({ name: "", ownerMobile: "", maxDoctors: "2", maxNurses: "2" });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api<{ field?: string; id?: number }>("/api/admin/clinics", "POST", {
      name: f.name, ownerMobile: f.ownerMobile, max_doctors: Number(f.maxDoctors), max_nurses: Number(f.maxNurses),
    });
    setBusy(false);
    if (r.ok && r.data.id) return router.replace(`/admin/clinic/${r.data.id}?new=1`);
    setMsg((err(r.error) ?? "") + (r.data.field ? ` (${t("f_" + r.data.field)})` : ""));
  }

  return (
    <Page title={t("newClinic")} back="/admin">
      <form onSubmit={create}>
        <Card title={t("clinicDetails")}>
          <label>{t("f_name")}<input value={f.name} onChange={set("name")} minLength={3} maxLength={60} required /></label>
          <label>{t("ownerMobile")}<input inputMode="numeric" value={f.ownerMobile} onChange={(e) => set("ownerMobile")({ ...e, target: { ...e.target, value: mobileInput(e.target.value) } })} minLength={10}  required /></label>
          <div className="two">
            <label>{t("maxDoctors")}<input inputMode="numeric" value={f.maxDoctors} onChange={set("maxDoctors")} /></label>
            <label>{t("maxNurses")}<input inputMode="numeric" value={f.maxNurses} onChange={set("maxNurses")} /></label>
          </div>
        </Card>
        <Msg text={msg} />
        <button className="btn full" disabled={busy}>{t("createClinic")}</button>
      </form>
    </Page>
  );
}
