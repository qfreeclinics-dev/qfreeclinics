"use client";
import { tokenNo } from "@/lib/numbering";
import { to12 } from "@/lib/time12";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, dayLabel } from "./client";
import { useApp } from "./AppProvider";
import { logoutHome } from "./home";
import { Card, MoreButton, Page, Skeleton } from "./ui";
import PushPrompt from "./PushPrompt";

interface Appt { code: string; number: number; name: string; day: string; time: string | null; status: string; cancelReason: string | null; clinic: string; clinicSlug: string; doctor: string; speciality: string | null }
interface Notice { id: number; title: string; body: string; url: string | null; created_at: string; read_at: string | null }
interface My { mobile: string; name: string | null; home: string | null; upcoming: Appt[]; history: Appt[]; more: boolean; next: number }

/** The patient's own page: upcoming appointments, history of every visit, and notifications. */
export default function MyPage() {
  const { t } = useApp();
  const router = useRouter();
  const [my, setMy] = useState<My | null>(null);
  const [notes, setNotes] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"up" | "hist" | "notes">("up");

  useEffect(() => {
    void (async () => {
      const r = await api<My>("/api/my");
      if (r.error === "LOGIN_REQUIRED") return router.replace("/login?next=/my");
      if (r.ok) setMy(r.data);
      const n = await api<{ notifications: Notice[]; unread: number }>("/api/my/notifications");
      if (n.ok) { setNotes(n.data.notifications); setUnread(n.data.unread); }
    })();
  }, [router]);

  async function openNotes() {
    setTab("notes");
    if (unread > 0) { await api("/api/my/notifications", "POST"); setUnread(0); }
  }

  /** The history comes 20 at a time, so a patient with years of visits still opens the page fast. */
  async function loadMore() {
    if (!my) return;
    setBusy(true);
    const r = await api<My>(`/api/my?offset=${my.next}`);
    setBusy(false);
    if (r.ok) setMy({ ...my, history: [...my.history, ...r.data.history], more: r.data.more, next: r.data.next });
  }

  async function logout() {
    router.replace(await logoutHome());
  }

  const card = (a: Appt) => (
    <Card key={a.code + a.number}>
      <Link className="item" href={`/t/${a.code}`}>
        <div className="tk">{tokenNo(a.number)}</div>
        <div className="who">
          <b>{a.clinic}</b>
          <small>{a.doctor}{a.speciality ? ` · ${a.speciality}` : ""}</small>
          <small>{dayLabel(a.day)}{a.time ? ` · ${to12(a.time)}` : ""}</small>
          {a.status === "cancelled" && a.cancelReason !== null && <small className="err">{t("byClinic")}{a.cancelReason ? `: ${a.cancelReason}` : ""}</small>}
        </div>
        <span className={"pill " + (a.status === "done" ? "active" : a.status === "cancelled" ? "suspended" : "pending")}>{t("tk_" + a.status)}</span>
      </Link>
    </Card>
  );

  if (!my) return <Page title={t("myAppointments")} back="/"><Skeleton /></Page>;
  return (
    <Page title={t("myAppointments")} back={my.home ? `/c/${my.home}` : "/"}>
      <p className="muted center">{my.name ? `${my.name} · ` : ""}{my.mobile}</p>
      <PushPrompt />
      <div className="tabs">
        <button className="tab" aria-selected={tab === "up"} onClick={() => setTab("up")}>{t("upcoming")} ({my.upcoming.length})</button>
        <button className="tab" aria-selected={tab === "hist"} onClick={() => setTab("hist")}>{t("history")}</button>
        <button className="tab" aria-selected={tab === "notes"} onClick={openNotes}>🔔 {t("notifications")}{unread ? ` (${unread})` : ""}</button>
      </div>
      {tab === "up" && (my.upcoming.length ? my.upcoming.map(card) : <Card><p className="muted">{t("noUpcoming")}</p></Card>)}
      {tab === "hist" && (my.history.length ? my.history.map(card) : <Card><p className="muted">{t("noHistory")}</p></Card>)}
      {tab === "hist" && my.more && <MoreButton onClick={loadMore} busy={busy} label={t("showMore")} />}
      {tab === "notes" && (notes.length ? notes.map((n) => (
        <Card key={n.id}>
          <Link className="item" href={n.url ?? "/my"}>
            <div className="who"><b>{n.body}</b><small>{new Date(n.created_at).toLocaleDateString("en-GB").replaceAll("/", "-")}, {new Date(n.created_at).toLocaleTimeString("en-IN", { timeStyle: "short" })}</small></div>
          </Link>
        </Card>
      )) : <Card><p className="muted">{t("noNotifications")}</p></Card>)}
      <button className="btn ghost full" onClick={logout}>{t("logout")}</button>
    </Page>
  );
}
