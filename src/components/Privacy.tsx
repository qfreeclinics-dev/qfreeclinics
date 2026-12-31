"use client";
import { useApp } from "./AppProvider";
import { Card, Page } from "./ui";

export default function Privacy() {
  const { t } = useApp();
  return (
    <Page title={t("privacy")} back="/">
      <Card>
        <p>{t("pv_1")}</p>
        <p>{t("pv_2")}</p>
        <p>{t("pv_3")}</p>
        <p>{t("pv_4")}</p>
        <p>{t("contactUs")}: <a href="mailto:qfreeclinics@gmail.com">qfreeclinics@gmail.com</a></p>
        <p className="hint">{t("pv_note")}</p>
      </Card>
    </Page>
  );
}
