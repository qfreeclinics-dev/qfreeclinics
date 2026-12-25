"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";

interface Me { isSuper?: boolean; clinics?: { id: number; role: string }[] }
let cache: Me | null = null; // /api/me once per page load

const I = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const ICON = {
  queue: I(<><path d="M4 6h16M4 12h16M4 18h10" /></>),
  book: I(<><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M8 3v4M16 3v4M4 10h16" /></>),
  doctors: I(<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-4 3-6 7-6s7 2 7 6" /></>),
  nurses: I(<><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.5 2.5-5.5 6-5.5M16 11v6M13 14h6" /></>),
  stats: I(<><path d="M5 20V10M12 20V4M19 20v-7" /></>),
  settings: I(<><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></>),
  leave: I(<><path d="M3 18h18M5 18a7 7 0 0 1 14 0M12 5v3M6 8l1.5 1.5M18 8l-1.5 1.5" /></>),
  mine: I(<><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M8 3v4M16 3v4M8 14l3 3 5-6" /></>),
};

/** Bottom tab bar for the clinic's own screens, like a phone app. The tabs depend on the role. */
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
  if (!role) return null;
  const base = `/clinic/${id}`;
  const tabs: [string, string, string, keyof typeof ICON][] =
    role === "owner"
      ? [[base, t("tab_queue"), "q", "queue"], [`${base}/schedule`, t("appointments"), "s", "book"], [`${base}/doctors`, t("doctors"), "d", "doctors"], [`${base}/nurses`, t("nursesTitle"), "n", "nurses"], [`${base}/stats`, t("stats"), "t", "stats"], [`${base}/leave`, t("leaveTab"), "l", "leave"]]
      : role === "doctor"
        ? [[base, t("tab_queue"), "q", "queue"], [`${base}/schedule`, t("appointments"), "s", "book"], [doc ? `${base}/doctors/${doc}` : base, t("tab_mine"), "m", "mine"], [`${base}/leave`, t("leaveTab"), "l", "leave"]]
        : [[base, t("tab_queue"), "q", "queue"], [`${base}/schedule`, t("appointments"), "s", "book"], [`${base}/leave`, t("leaveTab"), "l", "leave"]];
  const active = (href: string) => (href === base ? path === base : path === href || path.startsWith(href + "/"));
  return (
    <nav className="tabbar" aria-label="Clinic">
      {tabs.map(([href, label, k, icon]) => (
        <Link key={k} href={href} className={active(href) ? "on" : ""} aria-current={active(href) ? "page" : undefined}>
          {ICON[icon]}
          <span>{label}</span>
          {k === "l" && waiting > 0 && <em className="badge">{waiting}</em>}
        </Link>
      ))}
    </nav>
  );
}
