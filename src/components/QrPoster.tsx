"use client";
import { useMemo } from "react";
import { usePoll } from "./client";
import { useApp } from "./AppProvider";
import { Page, Skeleton } from "./ui";
import ShareActions from "./ShareActions";
import { qrMatrix, qrPath } from "@/lib/qr";
import type { StaffView } from "@/lib/types";

export default function QrPoster({ id }: { id: string }) {
  const { t } = useApp();
  const { data } = usePoll<StaffView>(`/api/clinic/${id}/queue`, 600000);
  const link = data?.clinic.link ?? null;
  const qr = useMemo(() => (link ? { m: qrMatrix(link) } : null), [link]);
  if (!data || !qr) return <Page title={t("qrPoster")} back={`/clinic/${id}`}><Skeleton kind="poster" /></Page>;
  const n = qr.m.length;
  return (
    <Page title={t("qrPoster")} back={`/clinic/${id}`}>
      <div className="poster">
        <h2>{data.clinic.name}</h2>
        <svg viewBox={`-4 -4 ${n + 8} ${n + 8}`} className="qr" shapeRendering="crispEdges" role="img" aria-label="QR code">
          <rect x="-4" y="-4" width={n + 8} height={n + 8} fill="#fff" />
          <path d={qrPath(qr.m)} fill="#000" />
        </svg>
        <p className="big2">Scan with your phone and take a token</p>
        <p className="link">{link}</p>
        <p className="powered">{t("poweredBy")} <img src="/brand/icon.svg" alt="" width={18} height={18} /><b>{t("appName")}</b></p>
      </div>
      <ShareActions name={data.clinic.name} link={link!} />
      <button className="btn full noprint" onClick={() => window.print()}>{t("print")}</button>
      <p className="hint noprint">{t("qrHint")}</p>
    </Page>
  );
}
