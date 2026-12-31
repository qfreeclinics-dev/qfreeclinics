"use client";
import { useState } from "react";
import { useApp } from "./AppProvider";
import { ownerWhatsApp } from "./ownerMessage";
import { downloadQr } from "./shareQr";
import { Msg } from "./ui";
import { cleanMobile } from "@/lib/validate";
import { mobileInput } from "@/lib/validate";

/** navigator.clipboard exists only on https, so an older way is used elsewhere (or when it refuses). */
async function copy(text: string): Promise<boolean> {
  if (navigator.clipboard && (await navigator.clipboard.writeText(text).then(() => true, () => false))) return true;
  const el = document.createElement("textarea");
  el.value = text;
  document.body.appendChild(el);
  el.select();
  const ok = document.execCommand("copy");
  el.remove();
  return ok;
}

/** Ways to pass on a clinic's link: to the owner, to a typed number, copy, or download the QR picture. */
export default function ShareActions({ name, link, ownerMobile }: { name: string; link: string; ownerMobile?: string }) {
  const { t } = useApp();
  const [number, setNumber] = useState("");
  const [copied, setCopied] = useState(false);
  const mobile = cleanMobile(number);
  const text = t("shareText", { name, link });
  return (
    <div className="noprint">
      {ownerMobile && (
        <a className="btn full wa" href={ownerWhatsApp(t, name, link, ownerMobile)} target="_blank" rel="noreferrer">{t("waToOwner")}</a>
      )}
      <label>{t("sendNumber")}<input type="tel" inputMode="numeric" value={number} onChange={(e) => setNumber(mobileInput(e.target.value))} /></label>
      {mobile ? (
        <a className="btn full wa" href={`https://wa.me/91${mobile}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{t("sendOnWa")}</a>
      ) : (
        <button className="btn full" disabled>{t("sendOnWa")}</button>
      )}
      <div className="two">
        <button className="btn sm ghost" onClick={async () => setCopied(await copy(link))}>{t("copyLink")}</button>
        <button className="btn sm ghost" onClick={() => downloadQr(name, link, text)}>{t("downloadQr")}</button>
      </div>
      <Msg text={copied ? t("linkCopied") : null} ok />
    </div>
  );
}
