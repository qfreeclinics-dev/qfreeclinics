"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, dayLabel } from "./client";
import { useApp } from "./AppProvider";
import { ask } from "./ask";
import { Card, Msg, Page, Skeleton, useErr } from "./ui";

interface Row { id: number; name: string; mobile: string | null; dueOn: string; reason: string | null; doctor: string; booked: boolean; tab: "week" | "later" | "missed" }
interface Res { ready: boolean; clinic?: string; slug?: string; visits: Row[] }

/** Who should come again: this week, later, and who missed. Call or WhatsApp the ones who have not booked. */
export default function NextVisitList({ id }: { id: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [data, setData] = useState<Res | null>(null);
  const [tab, setTab] = useState<Row["tab"]>("week");
  const [msg, setMsg] = useState<string | null>(null);
  const url = `/api/clinic/${id}/next-visits`;
  const load = useCallback(async () => {
    const r = await api<Res>(url);
    if (r.error === "LOGIN_REQUIRED") return router.replace(`/login?next=/clinic/${id}/next-visits`);
    if (!r.ok) return setMsg(err(r.error));
    setData(r.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  useEffect(() => { void load(); }, [load]);

  async function remove(v: Row) {
    if (!(await ask(t("nvConfirmRemove", { name: v.name }), { danger: true }))) return;
    const r = await api(url, "DELETE", { id: v.id });
    if (!r.ok) setMsg(err(r.error));
    await load();
  }

  if (!data) return <Page title={t("nvList")} tabs={id} back={`/clinic/${id}`}>{msg ? <Msg text={msg} /> : <Skeleton kind="lines" rows={4} />}</Page>;
  const shown = data.visits.filter((v) => v.tab === tab);
  const wa = (v: Row) => `https://wa.me/91${v.mobile}?text=${encodeURIComponent(t("nvWa", { name: v.name, clinic: data.clinic ?? "", d: dayLabel(v.dueOn), url: `${window.location.origin}/c/${data.slug}` }))}`;
  return (
    <Page title={t("nvList")} tabs={id} back={`/clinic/${id}`}>
      {!data.ready && <Card tone="warn"><p>{t("e_NOT_READY")}</p></Card>}
      <p className="hint">{t("nvAboutStaff")}</p>
      <div className="segs" role="tablist">
        {(["week", "later", "missed"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t("nvTab_" + k)} <i>({data.visits.filter((v) => v.tab === k).length})</i></button>
        ))}
      </div>
      <Msg text={msg} />
      {!shown.length && (
        <section className="card ap-empty">
          <i aria-hidden="true">🗓️</i>
          <h3>{t("nobodyHere")}</h3>
        </section>
      )}
      {/* the same card as the patient's pages */}
      {shown.map((v) => (
        <section className="card ap" key={v.id}>
          <div className="ap-head">
            <div className="ap-token"><small>{new Date(v.dueOn + "T00:00:00Z").toLocaleString("en-IN", { month: "short", timeZone: "UTC" })}</small><b>{Number(v.dueOn.slice(8))}</b></div>
            <div className="ap-who">
              <b>{v.name}</b>
              <small>{[v.reason, v.doctor].filter(Boolean).join(" · ")}</small>
            </div>
            <span className={"pill " + (v.booked ? "active" : "pending")}>{t(v.booked ? "nvBooked" : "nvNotBooked")}</span>
          </div>
          <div className="ap-when">
            <span>📅 {dayLabel(v.dueOn)}</span>
            {v.mobile && <span>📱 {v.mobile}</span>}
          </div>
          {!v.mobile && <p className="ap-name">{t("nvNoMobile")}</p>}
          <div className="ap-btns">
            <button type="button" className="btn ghost danger" onClick={() => void remove(v)}>{t("removeDay")}</button>
            {!v.booked && v.mobile && (
              <>
                <a className="btn ghost" href={`tel:${v.mobile}`}>📞 {t("callClinic")}</a>
                <a className="btn wa" href={wa(v)} target="_blank" rel="noreferrer">WhatsApp</a>
              </>
            )}
          </div>
        </section>
      ))}
    </Page>
  );
}
