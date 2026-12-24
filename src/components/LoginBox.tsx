"use client";
import { useState, type FormEvent } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Msg, useErr } from "./ui";
import { widgetSend, widgetVerify } from "./msg91Widget";

/** Mobile + OTP form. Used on the login page and inside the clinic page. Calls onDone() after a successful login. */
export default function LoginBox({ onDone, admin = false }: { onDone: () => void; admin?: boolean }) {
  const { t } = useApp();
  const err = useErr();
  const [step, setStep] = useState<"mobile" | "otp">("mobile");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // true when the MSG91 widget sent the code
  const [viaWidget, setViaWidget] = useState(false);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api("/api/auth/send", "POST", { mobile, admin });
    let error = r.ok ? null : r.error;
    const widget = (r.data as { widget?: { widgetId: string; tokenAuth: string } | null } | null)?.widget;
    if (r.ok && widget) {
      try {
        await widgetSend(widget, mobile.replace(/\D/g, "").slice(-10));
      } catch (e2) {
        console.error(e2);
        error = "SEND_FAILED";
      }
    }
    setViaWidget(Boolean(widget));
    setBusy(false);
    if (!error) setStep("otp");
    else setMsg(err(error));
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    let proof: { code?: string; accessToken?: string } = { code };
    if (viaWidget) {
      try {
        proof = { accessToken: await widgetVerify(code) };
      } catch (e2) {
        console.error(e2);
        setBusy(false);
        setMsg(err("WRONG_OTP"));
        return;
      }
    }
    const r = await api("/api/auth/verify", "POST", { mobile, ...proof, admin });
    setBusy(false);
    if (r.ok) onDone();
    else setMsg(err(r.error));
  }

  return step === "mobile" ? (
    <form onSubmit={send}>
      <label>
        {t("mobile")}
        <input required inputMode="numeric" autoComplete="tel" maxLength={14} value={mobile} onChange={(e) => setMobile(e.target.value)} minLength={10} placeholder="98765 43210" />
      </label>
      <Msg text={msg} />
      <button className="btn full" disabled={busy}>{t("sendOtp")}</button>
    </form>
  ) : (
    <form onSubmit={verify}>
      <p>{t("otpSent", { mobile })}</p>
      <label>
        {t("otp")}
        <input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} minLength={viaWidget ? 4 : 6} />
      </label>
      <Msg text={msg} />
      <button className="btn full" disabled={busy}>{t("verify")}</button>
      <button type="button" className="btn ghost full" onClick={() => { setStep("mobile"); setCode(""); setMsg(null); }}>{t("changeNumber")}</button>
    </form>
  );
}
