"use client";
import { useApp } from "./AppProvider";

export interface Issued { number: number; name: string; mobile: string | null; link: string; doctor: string; slotTime: string | null }

/** A token just given at the desk: with a mobile number, send it on WhatsApp or call them. The link shows the live queue. */
export default function TokenShare({ clinic, token }: { clinic: string; token: Issued }) {
  const { t } = useApp();
  const time = token.slotTime ? "\n" + t("waTokenTime", { time: token.slotTime }) : "";
  const text = t("waToken", { clinic, n: token.number, name: token.name, doctor: token.doctor, url: token.link, time });
  return (
    <div className="ticket" role="status">
      <p className="ticket-ok">✓ {t("tokenIssued")}</p>
      <div className="ticket-main">
        <div className="ticket-no">{token.number}</div>
        <div className="who">
          <b>{token.name}</b>
          <small>{[token.doctor, token.slotTime && `🕒 ${token.slotTime}`].filter(Boolean).join(" · ")}</small>
        </div>
      </div>
      {token.mobile && (
        <div className="ticket-acts">
          <a className="btn wa" href={`https://wa.me/91${token.mobile}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{t("sendOnWa")}</a>
          <a className="btn ghost" href={`tel:${token.mobile}`}>📞 {t("callShort")}</a>
        </div>
      )}
    </div>
  );
}
