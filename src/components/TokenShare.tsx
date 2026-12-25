"use client";
import { useApp } from "./AppProvider";

export interface Issued { number: number; name: string; mobile: string | null; link: string; doctor: string; slotTime: string | null }

/** A token just given at the desk: send it to the patient on WhatsApp, or call them. The link shows the live queue. */
export default function TokenShare({ clinic, token }: { clinic: string; token: Issued }) {
  const { t } = useApp();
  const time = token.slotTime ? "\n" + t("waTokenTime", { time: token.slotTime }) : "";
  const text = t("waToken", { clinic, n: token.number, name: token.name, doctor: token.doctor, url: token.link, time });
  return (
    <div className="issued">
      <div className="bignum">{token.number}</div>
      <div className="who"><b>{token.name}</b>{token.slotTime && <span className="pill">🕒 {token.slotTime}</span>}<small className="muted">{t("tokenIssued")}</small></div>
      <a className="round wa" href={`https://wa.me/${token.mobile ? "91" + token.mobile : ""}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" aria-label={t("waShare")} title={t("waShare")}>
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M3.5 20.5l1.3-4.2a8.6 8.6 0 1 1 3 3z" strokeLinejoin="round" />
          <path d="M9 8.2c-.6.5-.8 1.5-.2 2.800 1 2 2.600 3.500 4.700 4.300 1.200.3 2.100-.2 2.400-1l-2-1.100-.9.9c-1.300-.5-2.300-1.500-2.900-2.700l.8-.9-.9-2.200z" fill="currentColor" stroke="none" />
        </svg>
      </a>
      {token.mobile && <a className="round" href={`tel:${token.mobile}`} aria-label={t("callPatient")} title={t("callPatient")}>📞</a>}
    </div>
  );
}
