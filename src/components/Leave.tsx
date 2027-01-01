"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, dayLabel } from "./client";
import MonthPick from "./MonthPick";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr, Skeleton } from "./ui";
import { ask } from "./ask";
import { dayRuns, MAX_LEAVE_DAYS, LEAVE_HORIZON, type LeaveRow } from "@/lib/leave";
import { addDays } from "@/lib/time";

type Req = LeaveRow & { affected: number | null };
interface Data { role: "owner" | "nurse" | "doctor" | "super"; today: string; requests: Req[]; pending: number; off?: { day: string; note: string | null }[] }

const rangeText = (days: string[]) => dayRuns(days).map((r) => (r.length === 1 ? dayLabel(r[0]) : `${dayLabel(r[0])} – ${dayLabel(r[r.length - 1])}`)).join(", ");

/**
 * Leave for doctors and nurses: pick dates on a calendar, give a reason, send. The owner approves or rejects.
 * The owner sees every request here; the doctor or nurse sees their own and can cancel them.
 */
export default function Leave({ id }: { id: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [closed, setClosed] = useState<{ day: string; reason: string | null }[]>([]);
  const [cpick, setCpick] = useState<string[]>([]);
  const [creason, setCreason] = useState("");

  const load = useCallback(async () => {
    const r = await api<Data>(`/api/clinic/${id}/leave`);
    if (r.error === "LOGIN_REQUIRED") return router.replace(`/login?next=/clinic/${id}/leave`);
    if (!r.ok) return setMsg(err(r.error));
    setData(r.data);
    const c = await api<{ days: { day: string; reason: string | null }[] }>(`/api/clinic/${id}/closed`);
    if (c.ok) setClosed(c.data.days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, router]);
  useEffect(() => { void load(); }, [load]);

  if (!data) return <Page title={t("leaveTitle")} tabs={id} back={`/clinic/${id}`}>{msg ? <Msg text={msg} /> : <Skeleton kind="calendar" />}</Page>;

  const boss = data.role === "owner" || data.role === "super";
  const today = data.today;
  const last = addDays(today, LEAVE_HORIZON);
  const mine = data.requests.filter((r) => r.status === "pending" || r.status === "approved");
  const status = new Map<string, "pending" | "approved">();
  if (!boss) for (const r of mine) for (const d of r.days) status.set(d, r.status as "pending" | "approved");

  const toggle = (d: string) => {
    setOk(null); setMsg(null);
    setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : p.length >= MAX_LEAVE_DAYS ? p : [...p, d].sort()));
  };

  async function submit() {
    if (!picked.length) return setMsg(t("pickDays"));
    setBusy(true); setMsg(null); setOk(null);
    const r = await api(`/api/clinic/${id}/leave`, "POST", { days: picked, reason });
    setBusy(false);
    if (!r.ok) return setMsg(err(r.error));
    setPicked([]); setReason(""); setOk(t("leaveSent"));
    void load();
  }

  async function closeClinic() {
    if (!cpick.length) return setMsg(t("pickDays"));
    if (!(await ask(t("confirmClose", { n: cpick.length }), { danger: true }))) return;
    setBusy(true); setMsg(null); setOk(null);
    const r = await api<{ cancelled?: number }>(`/api/clinic/${id}/closed`, "POST", { days: cpick, reason: creason });
    setBusy(false);
    if (!r.ok) return setMsg(err(r.error));
    setCpick([]); setCreason("");
    setOk(r.data.cancelled ? t("closedSavedCancelled", { n: r.data.cancelled }) : t("closedSaved"));
    void load();
  }

  async function reopen(day: string) {
    setMsg(null); setOk(null);
    const r = await api(`/api/clinic/${id}/closed`, "DELETE", { day });
    if (!r.ok) setMsg(err(r.error));
    else setOk(t("reopened"));
    void load();
  }

  async function act(r: Req, action: "approve" | "reject" | "cancel") {
    if (action === "cancel" && !(await ask(t("confirmCancelLeave"), { danger: true }))) return;
    if (action === "approve" && (r.affected ?? 0) > 0 && !(await ask(t("confirmApproveAffected", { n: r.affected ?? 0 }), { danger: true }))) return;
    setMsg(null); setOk(null);
    const x = await api<{ cancelled?: number }>(`/api/clinic/${id}/leave/${r.id}`, "PATCH", { action, note: notes[r.id] ?? "" });
    if (!x.ok) setMsg(err(x.error));
    else setOk(action === "approve" ? (x.data.cancelled ? t("leaveApprovedCancelled", { n: x.data.cancelled }) : t("leaveApproved")) : action === "reject" ? t("leaveRejected") : t("leaveCancelled"));
    void load();
  }

  const pending = data.requests.filter((r) => r.status === "pending");
  const rest = data.requests.filter((r) => r.status !== "pending");
  const canCancel = (r: Req) => !boss && (r.status === "pending" || (r.status === "approved" && r.days.some((d) => d >= today)));

  const card = (r: Req) => (
    <div key={r.id} className="row leaverow">
      <div>
        <b>{boss ? r.name : rangeText(r.days)}</b>
        <span className={"pill " + (r.status === "approved" ? "active" : r.status === "pending" ? "pending" : "suspended")}>{t("ls_" + r.status)}</span>
        {boss && <div className="mu">{t("role_" + (r.role === "doctor" ? "doctor" : "nurse"))} · {rangeText(r.days)} · {t("nDays", { n: r.days.length })}</div>}
        {r.reason && <div className="mu">{r.reason}</div>}
        {r.decision_note && <div className="mu">↳ {r.decision_note}</div>}
        {r.status === "approved" && r.cancelled_tokens > 0 && <div className="mu">{t("tokensCancelled", { n: r.cancelled_tokens })}</div>}
        {boss && r.status === "pending" && r.affected !== null && <div className={r.affected ? "err" : "mu"}>{r.affected ? t("willCancel", { n: r.affected }) : t("noBookings")}</div>}
        {boss && r.status === "pending" && (
          <>
            <input placeholder={t("noteOptional")} value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} maxLength={120} />
            <div className="two">
              <button className="btn" onClick={() => act(r, "approve")}>{t("approve")}</button>
              <button className="btn ghost" onClick={() => act(r, "reject")}>{t("reject")}</button>
            </div>
          </>
        )}
        {canCancel(r) && <button className="btn sm ghost" onClick={() => act(r, "cancel")}>{t("cancelRequest")}</button>}
      </div>
    </div>
  );

  return (
    <Page title={t("leaveTitle")} tabs={id} back={`/clinic/${id}`}>
      <Msg text={msg} />
      <Msg text={ok} ok />
      {boss && (
        <Card title={t("leaveToApprove")}>
          {pending.length ? pending.map(card) : <p className="muted">{t("noPendingLeave")}</p>}
        </Card>
      )}

      {boss && (
        <Card title={"🏥 " + t("clinicHolidays")}>
          <p className="hint">{t("clinicHolidaysHint")}</p>
          <MonthPick today={today} last={last} picked={cpick} onToggle={(d) => setCpick((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d].sort()))} marks={Object.fromEntries(closed.map((c) => [c.day, "l_closed"]))} />
          {cpick.length > 0 && <p className="hint"><b>{t("nDays", { n: cpick.length })}</b>: {rangeText(cpick)}</p>}
          <label>{t("leaveReason")}<input value={creason} onChange={(e) => setCreason(e.target.value)} maxLength={120} placeholder={t("holidayReasonEx")} /></label>
          <button className="btn full" disabled={busy || !cpick.length} onClick={closeClinic}>{t("closeClinicDays")}</button>
          {closed.length > 0 && (
            <div className="closedlist">
              {closed.map((c) => (
                <div key={c.day} className="row">
                  <div><b>{dayLabel(c.day)}</b>{c.reason && <div className="mu">{c.reason}</div>}</div>
                  <button className="btn sm ghost" onClick={() => reopen(c.day)}>{t("openAgain")}</button>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {!boss && (
        <Card title={t("pickLeaveDays")}>
          <p className="hint">{t("leaveFlowHint")}</p>
          <MonthPick today={today} last={last} picked={picked} onToggle={toggle} marks={Object.fromEntries([...[...status].map(([d, st]) => [d, "l_" + st]), ...(data.off ?? []).map((x) => [x.day, "leave"]), ...closed.map((c) => [c.day, "l_closed"])])} />
          <p className="legend"><span><i className="cd picked" />{t("selected")}</span> <span><i className="cd l_pending" />{t("ls_pending")}</span> <span><i className="cd l_approved" />{t("ls_approved")}</span> <span><i className="cd leave" />{t("k_leave")}</span> <span><i className="cd l_closed" />{t("clinicClosedDay")}</span></p>
          {(data.off ?? []).map((x) => <p key={x.day} className="hint">🏖 <b>{dayLabel(x.day)}</b> · {t("k_leave")}{x.note ? ` · ${x.note}` : ""}</p>)}
          {closed.map((c) => <p key={c.day} className="hint">🏥 <b>{dayLabel(c.day)}</b> · {t("clinicClosedDay")}{c.reason ? ` · ${c.reason}` : ""}</p>)}
          {picked.length > 0 && <p className="hint"><b>{t("nDays", { n: picked.length })}</b>: {rangeText(picked)}</p>}
          <label>{t("leaveReason")}<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} placeholder={t("leaveReasonEx")} /></label>
          <button className="btn full" disabled={busy || !picked.length} onClick={submit}>{t("sendLeave")}</button>
          {picked.length > 0 && <button className="btn ghost full" onClick={() => setPicked([])}>{t("clearDays")}</button>}
        </Card>
      )}

      <Card title={boss ? t("leaveHistory") : t("myLeave")}>
        {(boss ? rest : data.requests).length ? (boss ? rest : data.requests).map(card) : <p className="muted">{t("noLeaveYet")}</p>}
      </Card>
    </Page>
  );
}
