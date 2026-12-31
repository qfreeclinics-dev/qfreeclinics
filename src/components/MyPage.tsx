"use client";
import { tokenNo } from "@/lib/numbering";
import { to12 } from "@/lib/time12";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, dayLabel } from "./client";
import { useApp } from "./AppProvider";
import { MoreButton, Page, Skeleton } from "./ui";
import PushPrompt from "./PushPrompt";
import { NoticeBell, PatientTabs } from "./PatientNav";

interface Appt { code: string; number: number; name: string; day: string; time: string | null; status: string; cancelReason: string | null; clinic: string; clinicSlug: string; doctor: string; speciality: string | null }
type Group = "up" | "done" | "cancelled";
interface My { mobile: string; name: string | null; home: string | null; upcoming: Appt[]; history: Appt[]; more: boolean; next: number }

/** The patient's own page: upcoming appointments and the history of every visit. */
export default function MyPage() {
  const { t } = useApp();
  const router = useRouter();
  const [my, setMy] = useState<My | null>(null);
  const [busy, setBusy] = useState(false);
  const [group, setGroup] = useState<Group>("up");

  useEffect(() => {
    void (async () => {
      const r = await api<My>("/api/my");
      if (r.error === "LOGIN_REQUIRED") return router.replace("/login?next=/my");
      if (r.ok) setMy(r.data);
    })();
  }, [router]);

  /** The history comes 20 at a time, so a patient with years of visits still opens the page fast. */
  async function loadMore() {
    if (!my) return;
    setBusy(true);
    const r = await api<My>(`/api/my?offset=${my.next}`);
    setBusy(false);
    if (r.ok) setMy({ ...my, history: [...my.history, ...r.data.history], more: r.data.more, next: r.data.next });
  }

  const card = (a: Appt) => (
    <section className="card ap" key={a.code + a.number}>
      <div className="ap-head">
        <div className="ap-token"><small>{t("apToken")}</small><b>{tokenNo(a.number)}</b></div>
        <div className="ap-who">
          <b>{a.doctor}</b>
          <small>{[a.speciality, a.clinic].filter(Boolean).join(" · ")}</small>
        </div>
        <span className={"pill " + (a.status === "done" ? "active" : a.status === "cancelled" ? "suspended" : "pending")}>{t("tk_" + a.status)}</span>
      </div>
      <div className="ap-when">
        <span>📅 {dayLabel(a.day)}</span>
        {a.time && <span>🕒 {to12(a.time)}</span>}
      </div>
      <p className="ap-name">{a.name}</p>
      {a.status === "cancelled" && a.cancelReason !== null && <p className="err">{t("byClinic")}{a.cancelReason ? `: ${a.cancelReason}` : ""}</p>}
      <div className="ap-btns">
        <Link className="btn ghost" href={`/t/${a.code}`}>{t("openToken")}</Link>
        {group !== "up" && <Link className="btn" href={`/c/${a.clinicSlug}`}>{t("apAgain")}</Link>}
      </div>
    </section>
  );

  if (!my) return <Page title={t("myAppointments")}><Skeleton /></Page>;
  const lists: Record<Group, Appt[]> = {
    up: my.upcoming,
    done: my.history.filter((a) => a.status !== "cancelled"),
    cancelled: my.history.filter((a) => a.status === "cancelled"),
  };
  const shown = lists[group];
  return (
    <Page title={t("myAppointments")} right={<NoticeBell />} bottom={<PatientTabs slug={my.home} on="my" />}>
      <PushPrompt />
      <div className="ap-seg">
        {([["up", "upcoming"], ["done", "apDone"], ["cancelled", "apCancelled"]] as const).map(([g, key]) => (
          <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>{t(key)}{g === "up" && my.upcoming.length ? ` (${my.upcoming.length})` : ""}</button>
        ))}
      </div>
      {shown.map(card)}
      {shown.length === 0 && (
        <section className="card ap-empty">
          <i aria-hidden="true">{group === "up" ? "🗓️" : group === "done" ? "🏁" : "🚫"}</i>
          <h3>{t(group === "up" ? "noUpcoming" : group === "done" ? "noHistory" : "apNoCancelled")}</h3>
          {group === "up" && my.home && <Link className="btn full" href={`/c/${my.home}`}>{t("cp_book")}</Link>}
        </section>
      )}
      {group !== "up" && my.more && <MoreButton onClick={loadMore} busy={busy} label={t("showMore")} />}
    </Page>
  );
}
