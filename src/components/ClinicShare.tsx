"use client";
import { useMemo } from "react";
import ShareActions from "./ShareActions";
import { qrMatrix, qrPath } from "@/lib/qr";

/** The clinic's short link and its QR code, with ways to send them. */
export default function ClinicShare({ name, link, ownerMobile }: { name: string; link: string; ownerMobile?: string }) {
  const m = useMemo(() => qrMatrix(link), [link]);
  const n = m.length;
  return (
    <div className="share">
      <svg viewBox={`-4 -4 ${n + 8} ${n + 8}`} className="qr small" shapeRendering="crispEdges" role="img" aria-label="QR code">
        <rect x="-4" y="-4" width={n + 8} height={n + 8} fill="#fff" />
        <path d={qrPath(m)} fill="#000" />
      </svg>
      <p className="link">{link}</p>
      <ShareActions name={name} link={link} ownerMobile={ownerMobile} />
    </div>
  );
}
