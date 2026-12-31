"use client";
import { useApp } from "./AppProvider";
import { mobileInput } from "@/lib/validate";

/** The clinic's phone numbers: mobile 1 is required, mobile 2 and two landlines are optional. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function ContactFields({ f, set }: { f: Record<string, string>; set: (k: any) => (e: { target: { value: string } }) => void }) {
  const { t } = useApp();
  return (
    <>
      <p className="hint">{t("contactHint")}</p>
      <label>{t("f_phone")}<input inputMode="numeric" value={f.phone ?? ""} onChange={(e) => set("phone")({ ...e, target: { ...e.target, value: mobileInput(e.target.value) } })}  required /></label>
      <label>{t("f_phone2")}<input inputMode="numeric" value={f.phone2 ?? ""} onChange={(e) => set("phone2")({ ...e, target: { ...e.target, value: mobileInput(e.target.value) } })} /></label>
      <div className="two">
        <label>{t("f_landline")}<input inputMode="tel" value={f.landline ?? ""} onChange={set("landline")} maxLength={16} /></label>
        <label>{t("f_landline2")}<input inputMode="tel" value={f.landline2 ?? ""} onChange={set("landline2")} maxLength={16} /></label>
      </div>
    </>
  );
}
