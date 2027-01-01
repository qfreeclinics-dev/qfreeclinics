"use client";
import { dmy } from "@/lib/time";
import { istParts } from "@/lib/slots";
import { to12 } from "@/lib/time12";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, usePoll } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, MoreButton, Page, useErr, Skeleton } from "./ui";
import { leave } from "./home";
import LoginForm from "./LoginForm";
import DemoRequests from "./DemoRequests";
import RefreshSettings from "./RefreshSettings";
import type { ClinicState, Summary } from "@/lib/plan";

export interface AdminRow {
  id: number;
  name: string;
  district: string | null;
  stateName: string | null;
  owner_mobile: string;
  slug: string;
  link: string;
  logo_version: number;
  state: ClinicState;
  plan: "demo" | "paid";
  valid_from: string | null;
  valid_till: string | null;
  daysLeft: number | null;
  max_doctors: number;
  max_nurses: number;
  doctors: number;
  nurses: number;
  tokensToday: number;
  smsMonth: number;
  lastSeen: Partial<Record<"owner" | "doctor" | "nurse", string>> | null;
}

type Filter = "all" | ClinicState;
// "01-01-2027, 10:30 AM", in India's time
const when = (iso: string) => `${dmy(istParts(iso).day)}, ${to12(istParts(iso).time)}`;

const TILES: [Filter, keyof Summary][] = [["all", "total"], ["active", "active"], ["demo", "demo"], ["hold", "hold"], ["expired", "expired"], ["deleted", "deleted"]];

/** The super admin's home: how many clients in each state, and the list of clinics. Search, filter and paging run on the server. */
export default function AdminHome() {
  const { t } = useApp();
  const err = useErr();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [qd, setQd] = useState("");
  const [limit, setLimit] = useState(30);
  // wait for the person to stop typing before asking the server
  useEffect(() => {
    const h = setTimeout(() => setQd(q.trim()), 350);
    return () => clearTimeout(h);
  }, [q]);
  useEffect(() => setLimit(30), [filter, qd]);
  const { data, error } = usePoll<{ clinics: AdminRow[]; summary: Summary; today: string; total: number; more: boolean }>(`/api/admin/clinics?filter=${filter}&q=${encodeURIComponent(qd)}&limit=${limit}`, 60000);

  // the super admin always lands on the admin login
  const logout = () => void leave();

  // the first load shows a placeholder; later loads keep the old list on screen until the new one arrives
  // the super admin logs in right here on /admin
  if (!data && (error === "LOGIN_REQUIRED" || error === "FORBIDDEN")) return <LoginForm onDone={() => window.location.reload()} />;

  if (!data) return <Page title={t("adminTitle")}>{error ? <Msg text={err(error)} /> : <Skeleton kind="admin" />}</Page>;

  const list = data.clinics;
  const s = data.summary;

  return (
    <Page title={t("adminTitle")} right={<><Link className="btn sm" href="/admin/new">＋ {t("newClinic")}</Link><button className="ib t" style={{ padding: "0 10px" }} onClick={logout}>{t("logout")}</button></>}>
      <Link className="btn full ghost" href="/admin/maintenance">🛠️ {t("maintAdmin")}</Link>
      <DemoRequests />
      <div className="tiles">
        {TILES.map(([f, k]) => (
          <button key={f} className="tile" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            <b>{s[k]}</b>
            <span>{t("cs_" + (f === "all" ? "all" : f))}</span>
          </button>
        ))}
      </div>
      {s.endingSoon > 0 && <Card tone="warn"><p>⏳ {t("endingSoon", { n: s.endingSoon })}</p></Card>}
      <input placeholder={t("searchClinics")} value={q} onChange={(e) => setQ(e.target.value)} />
      <Card title={`${t("cs_" + filter)} (${data.total})`}>
        {list.length === 0 && <p className="muted">{t("noClinics")}</p>}
        {list.map((c) => (
          <Link key={c.id} href={`/admin/clinic/${c.id}`} className="row linkrow">
            <div>
              <b>{c.name}</b> <span className={"sbadge " + c.state}>{t("cs_" + c.state)}</span>
              <div className="mu">{t("ownerLine", { m: c.owner_mobile })}{c.district ? ` · ${c.district}` : ""}{c.stateName ? `, ${c.stateName}` : ""}</div>
              <div className="mu">{t("doctors")} {c.doctors}/{c.max_doctors} · {t("nursesTitle")} {c.nurses}/{c.max_nurses} · {t("tokensToday", { n: c.tokensToday })}</div>
              <div className="mu">🕒 {c.lastSeen ? `${t("lastUsed")}: ${(["owner", "doctor", "nurse"] as const).filter((r) => c.lastSeen?.[r]).map((r) => `${t("role_" + r)} ${when(c.lastSeen![r]!)}`).join(" · ")}` : t("neverUsed")}</div>
              {c.plan === "demo" || c.valid_till ? (
                <div className="mu">{c.plan === "demo" ? t("demoRange", { a: dmy(c.valid_from ?? "–"), b: dmy(c.valid_till ?? "–") }) : t("validTill", { d: dmy(c.valid_till ?? "") })}{c.daysLeft !== null && c.daysLeft >= 0 ? ` · ${t("daysLeft", { n: c.daysLeft })}` : ""}</div>
              ) : null}
            </div>
            <span aria-hidden="true">›</span>
          </Link>
        ))}
      </Card>
      {data.more && <MoreButton onClick={() => setLimit((n) => n + 30)} label={t("showMore")} />}
      <RefreshSettings />
    </Page>
  );
}
