"use client";
import { useState, type FormEvent } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Msg, useErr } from "./ui";
import { mobileInput } from "@/lib/validate";

/** Mobile + OTP form. Used on the login page and inside the clinic page. Calls onDone() after a successful login. */
export default function LoginBox({ onDone, admin = false, clinic }: { onDone: () => void; admin?: boolean; clinic?: string | null }) {
  const { t } = useApp();
  const err = useErr();
  const [step, setStep] = useState<"mobile" | "otp">("mobile");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [entering, setEntering] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api("/api/auth/send", "POST", { mobile, admin });
    setBusy(false);
    if (r.ok) setStep("otp");
    else setMsg(err(r.error));
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api("/api/auth/verify", "POST", { mobile, code, admin, clinic });
    if (!r.ok) {
      setBusy(false);
      return setMsg(err(r.error));
    }
    // the next screen takes a moment to know who logged in: the loader covers that wait, and goes when this box does
    setEntering(true);
    onDone();
    // never stuck: if this box is still here much later, give the screen back
    setTimeout(() => { setEntering(false); setBusy(false); }, 15000);
  }

  return step === "mobile" ? (
    <form onSubmit={send}>
      <label>
        {t("mobile")}
        <input required inputMode="numeric" autoComplete="tel"  value={mobile} onChange={(e) => setMobile(mobileInput(e.target.value))} minLength={10} placeholder="98765 43210" />
      </label>
      <Msg text={msg} />
      <button className="btn full" disabled={busy}>{t("sendOtp")}</button>
    </form>
  ) : (
    <form onSubmit={verify}>
      <p>{t("otpSent", { mobile })}</p>
      <label>
        {t("otp")}
        <input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} minLength={6} />
      </label>
      <Msg text={msg} />
      {entering && <div className="entering" role="status" aria-label={t("verify")}><i /></div>}
      <button className="btn full" disabled={busy}>{t("verify")}</button>
      <button type="button" className="btn ghost full" onClick={() => { setStep("mobile"); setCode(""); setMsg(null); }}>{t("changeNumber")}</button>
    </form>
  );
}
