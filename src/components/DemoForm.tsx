"use client";
import { useState, type FormEvent } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Msg, useErr } from "./ui";
import { mobileInput } from "@/lib/validate";

/** Home page: a clinic leaves its mobile number and we call back. */
export default function DemoForm() {
  const { t } = useApp();
  const err = useErr();
  const [mobile, setMobile] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api("/api/public/demo", "POST", { mobile });
    setBusy(false);
    if (r.ok) setSent(true);
    else setMsg(err(r.error));
  }

  if (sent) return <p className="lp-sent" role="status">✅ {t("lp_demoSent")}</p>;
  return (
    <form className="lp-code" onSubmit={send}>
      <label>
        {t("lp_demoAsk")}
        <input type="tel" inputMode="numeric" autoComplete="tel" value={mobile} onChange={(e) => setMobile(mobileInput(e.target.value))} placeholder={t("mobile")} minLength={10}  required />
      </label>
      <button className="btn big" type="submit" disabled={busy}>{t("lp_demoBtn")}</button>
      <Msg text={msg} />
    </form>
  );
}
