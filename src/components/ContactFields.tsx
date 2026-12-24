"use client";
import { useApp } from "./AppProvider";

/** The clinic's phone numbers: mobile 1 is required, mobile 2 and two landlines are optional. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function ContactFields({ f, set }: { f: Record<string, string>; set: (k: any) => (e: { target: { value: string } }) => void }) {
  const { t } = useApp();
  return (
    <>
      <p className="hint">{t("contactHint")}</p>
      <label>{t("f_phone")}<input inputMode="numeric" value={f.phone ?? ""} onChange={set("phone")} maxLength={14} required /></label>
      <label>{t("f_phone2")}<input inputMode="numeric" value={f.phone2 ?? ""} onChange={set("phone2")} maxLength={14} /></label>
      <div className="two">
        <label>{t("f_landline")}<input inputMode="tel" value={f.landline ?? ""} onChange={set("landline")} maxLength={16} /></label>
        <label>{t("f_landline2")}<input inputMode="tel" value={f.landline2 ?? ""} onChange={set("landline2")} maxLength={16} /></label>
      </div>
    </>
  );
}
