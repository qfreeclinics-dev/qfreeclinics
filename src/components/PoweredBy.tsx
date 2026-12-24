"use client";
import Link from "next/link";
import { useApp } from "./AppProvider";

/** Our brand at the foot of the pages patients see. The name is "appName" in messages/en.json. */
export default function PoweredBy() {
  const { t } = useApp();
  return (
    <p className="powered">
      {t("poweredBy")} <Link href="/"><img src="/brand/icon.svg" alt="" width={18} height={18} /><b>{t("appName")}</b></Link>
    </p>
  );
}
