"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { leave } from "./home";
import StaffAlerts from "./StaffAlerts";

interface Me { isSuper?: boolean; clinics?: { id: number; role: string; slug: string }[] }
let cache: Me | null = null; // /api/me once per page load
type Info = { slug: string; tv: boolean; visits: boolean };
const infoCache: Record<string, Info> = {}; // so the menu opens with all its rows the next time

const I = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const ICON = {
  queue: I(<><path d="M4 6h16M4 12h16M4 18h10" /></>),
  book: I(<><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M8 3v4M16 3v4M4 10h16" /></>),
  more: I(<><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></>),
};

/** Bottom bar of the clinic's own screens: the queue, the appointments, and everything else under "More" (by role). */
export default function StaffTabs({ id }: { id: string }) {
  const { t } = useApp();
  const path = usePathname() ?? "";
  const [me, setMe] = useState<Me | null>(cache);
  const [doc, setDoc] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    if (cache) return;
    void api<Me>("/api/me").then((r) => {
      if (r.ok) {
        cache = r.data;
        setMe(r.data);
      }
    });
  }, []);
  const role = me?.isSuper ? "owner" : me?.clinics?.find((c) => String(c.id) === id)?.role;
  useEffect(() => {
    if (role !== "doctor") return;
    void api<{ doctor: { id: number } | null }>(`/api/clinic/${id}/queue`).then((r) => r.ok && setDoc(r.data.doctor?.id ?? null));
  }, [role, id]);
  useEffect(() => {
    if (role !== "owner") return;
    void api<{ pending: number }>(`/api/clinic/${id}/leave`).then((r) => r.ok && setWaiting(r.data.pending));
  }, [role, id, path]);
  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [clinic, setClinic] = useState<Info | null>(infoCache[id] ?? null);
  // whether the clinic has a TV screen (and its address, for the super admin, who is not on its staff list)
  useEffect(() => {
    if (!open && infoCache[id]) return;
    void api<{ clinic: { slug: string }; tvOn?: boolean; nextVisit?: boolean }>(`/api/clinic/${id}/queue`).then((r) => r.ok && setClinic((infoCache[id] = { slug: r.data.clinic.slug, tv: Boolean(r.data.tvOn), visits: Boolean(r.data.nextVisit) })));
  }, [open, id]);
  if (!role) return null;
  const base = `/clinic/${id}`;
  // known from the login already, so Logout is there the moment the menu opens
  const slug = me?.clinics?.find((c) => String(c.id) === id)?.slug ?? clinic?.slug;
  const links: [string, string][] = [
    ...(role === "owner" ? [[`${base}/doctors`, t("doctors")], [`${base}/nurses`, t("nursesTitle")], [`${base}/stats`, t("stats")]] as [string, string][] : []),
    ...(role === "doctor" && doc ? [[`${base}/doctors/${doc}`, t("tab_mine")]] as [string, string][] : []),
    ...(clinic?.visits ? [[`${base}/next-visits`, t("nvList")]] as [string, string][] : []),
    [`${base}/leave`, t("leaveTab")],
    [`${base}/qr`, t("qrPoster")],
    ...(role === "owner" ? [[`${base}/settings`, t("settings")]] as [string, string][] : []),
  ];
  const active = (href: string) => (href === base ? path === base : path === href || path.startsWith(href + "/"));
  const close = () => {
    sheet.current?.close();
    setOpen(false);
  };
  return (
    <>
      <nav className="tabbar" aria-label="Clinic">
        {([[base, t("tab_queue"), "queue"], [`${base}/schedule`, t("appointments"), "book"]] as const).map(([href, label, icon]) => (
          <Link key={href} href={href} className={active(href) ? "on" : ""} aria-current={active(href) ? "page" : undefined}>
            {ICON[icon]}
            <span>{label}</span>
          </Link>
        ))}
        <button type="button" className={links.some(([href]) => active(href)) ? "on" : ""} aria-haspopup="dialog" onClick={() => { setOpen(true); sheet.current?.showModal(); }}>
          {ICON.more}
          <span>{t("more")}</span>
          {waiting > 0 && <em className="badge">{waiting}</em>}
        </button>
      </nav>
      <dialog ref={sheet} className="sheet" aria-label={t("more")} onClose={() => setOpen(false)} onClick={(e) => e.target === sheet.current && close()}>
        <div className="sheet-in">
          <div className="sheet-head">
            <b>{t("more")}</b>
            <button type="button" className="x" aria-label={t("close")} onClick={close}>✕</button>
          </div>
          <nav className="sheet-links">
            {links.map(([href, label]) => (
              <Link key={href} href={href} onClick={close}>{label}<span>{href.endsWith("/leave") && waiting > 0 ? `(${waiting}) ` : ""}›</span></Link>
            ))}
            {clinic?.tv && <a href={`/display/${clinic.slug}`} target="_blank" rel="noreferrer">{t("tvOpen")}<span>›</span></a>}
            <button type="button" className="danger" onClick={() => void leave(slug)}>{t("logout")}<span>›</span></button>
          </nav>
          {/* loaded with the page, not on tap, so the menu does not grow while it is open */}
          <StaffAlerts clinicId={id} row />
        </div>
      </dialog>
    </>
  );
}
