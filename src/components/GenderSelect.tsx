"use client";
import { useApp } from "./AppProvider";
import { GENDERS } from "@/lib/types";

export default function GenderSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useApp();
  return (
    <label>{t("f_gender")}
      <select required value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t("selectGender")}</option>
        {GENDERS.map((g) => <option key={g} value={g}>{t("g_" + g)}</option>)}
      </select>
    </label>
  );
}
