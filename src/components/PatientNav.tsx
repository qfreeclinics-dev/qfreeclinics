"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { useMyVisits } from "./useMyVisits";

interface Notice { id: number; title: string; body: string; url: string | null; created_at: string; read_at: string | null }

const I = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

/** The logged-in patient's bottom bar: the clinic's page, their appointments, and their profile. */
export function PatientTabs({ slug, on }: { slug: string | null; on: "home" | "my" | "visits" | "profile" }) {
  const { t } = useApp();
  // the tab is there only when the clinic has "Next visit"
  const { data: visits } = useMyVisits(slug);
  // a red dot on "Next visit": one is due within 7 days and no token is booked for it yet
  const week = new Date(Date.now() + 330 * 60000 + 7 * 86400000).toISOString().slice(0, 10);
  const visitDue = Boolean(visits?.ready && visits.visits.some((v) => !v.booked && v.dueOn <= week));
  // a dot on "My appointments": red = a token for today, green = only a later day
  const [dot, setDot] = useState<"live" | "upcoming" | null>(null);
  useEffect(() => {
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await api<{ upcoming: { day: string }[] }>("/api/my");
      if (!r.ok) return;
      const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
      setDot(r.data.upcoming.some((a) => a.day === today) ? "live" : r.data.upcoming.length ? "upcoming" : null);
    };
    void load();
    const timer = setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return (
    <nav className="tabbar" aria-label={t("myAppointments")}>
      <Link href={slug ? `/c/${slug}` : "/"} className={on === "home" ? "on" : ""} aria-current={on === "home" ? "page" : undefined}>
        {I(<path d="M4 11l8-7 8 7M6 9.5V20h12V9.5" />)}
        <span>{t("navHome")}</span>
      </Link>
      <Link href="/my" className={on === "my" ? "on" : ""} aria-current={on === "my" ? "page" : undefined}>
        {I(<><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M8 3v4M16 3v4M4 10h16" /></>)}
        <span>{t("myAppointments")}</span>
        {dot && <em className={"navdot " + dot} role="img" aria-label={t(dot === "live" ? "dotToday" : "dotLater")} />}
      </Link>
      {(visits?.ready || on === "visits") && (
        <Link href={slug ? `/next-visits?c=${slug}` : "/next-visits"} className={on === "visits" ? "on" : ""} aria-current={on === "visits" ? "page" : undefined}>
          {I(<><path d="M12 7v5l3 2" /><circle cx="12" cy="12" r="8.5" /></>)}
          <span>{t("nvTitle")}</span>
          {visitDue && <em className="navdot live" role="img" aria-label={t("nvDot")} />}
        </Link>
      )}
      <Link href="/profile" className={on === "profile" ? "on" : ""} aria-current={on === "profile" ? "page" : undefined}>
        {I(<><circle cx="12" cy="8" r="3.6" /><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6" /></>)}
        <span>{t("navProfile")}</span>
      </Link>
    </nav>
  );
}

/** The bell in the top bar: the notifications of the last two days, in a panel on the right. */
export function NoticeBell({ url = "/api/my/notifications" }: { url?: string }) {
  const { t } = useApp();
  const [notes, setNotes] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const sheet = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    const r = await api<{ notifications: Notice[]; unread: number }>(url);
    if (r.ok) {
      setNotes(r.data.notifications);
      setUnread(r.data.unread);
    }
  }, [url]);
  useEffect(() => {
    void load();
    // coming back to the app (after a push) shows the new one
    const back = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  async function open() {
    sheet.current?.showModal();
    if (unread > 0) {
      setUnread(0);
      await api(url, "POST");
    }
  }
  const close = () => sheet.current?.close();

  return (
    <>
      <button type="button" className="ib bell" aria-haspopup="dialog" aria-label={t("notifications") + (unread ? ` (${unread})` : "")} onClick={open}>
        {I(<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />)}
        {unread > 0 && <em className="badge">{unread}</em>}
      </button>
      <dialog ref={sheet} className="sheet side" aria-label={t("notifications")} onClick={(e) => e.target === sheet.current && close()}>
        <div className="sheet-in">
          <div className="sheet-head">
            <b>{t("notifications")}</b>
            <button type="button" className="x" aria-label={t("close")} onClick={close}>✕</button>
          </div>
          <p className="hint">{t("lastTwoDays")}</p>
          {notes.length === 0 && (
            <div className="pr-none">
              <i aria-hidden="true">🔔</i>
              <b>{t("noNotifications")}</b>
              <p>{t("noNotificationsHint")}</p>
            </div>
          )}
          <ul className="pr-notes">
            {notes.map((n) => (
              <li key={n.id}>
                <Link href={n.url ?? "/my"} onClick={close}>
                  <b>{n.body}</b>
                  <small>{new Date(n.created_at).toLocaleDateString("en-GB").replaceAll("/", "-")}, {new Date(n.created_at).toLocaleTimeString("en-IN", { timeStyle: "short" })}</small>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
