"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, useErr } from "./ui";

interface N { mobile: string; name: string | null; role: string; active: boolean; doctor_ids: number[] | null }

/** "Which nurses handle this doctor?" Changes each nurse's list of doctors. A nurse set to all doctors stays "all" while checked. */
export default function DoctorNurses({ clinicId, doctorId }: { clinicId: string; doctorId: number }) {
  const { t } = useApp();
  const err = useErr();
  const [nurses, setNurses] = useState<N[]>([]);
  const [all, setAll] = useState<number[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ staff: N[]; doctors: { id: number }[] }>(`/api/clinic/${clinicId}/staff`);
    if (r.ok) {
      setNurses(r.data.staff.filter((s) => s.role === "nurse" && s.active));
      setAll(r.data.doctors.map((d) => d.id));
    }
  }, [clinicId]);
  useEffect(() => { void load(); }, [load]);

  async function toggle(n: N) {
    setMsg(null);
    const current = n.doctor_ids ?? all;
    const handles = current.includes(doctorId);
    const next = handles ? current.filter((x) => x !== doctorId) : [...current, doctorId];
    if (next.length === 0) return setMsg(t("pickDoctorFirst"));
    const everyone = all.every((x) => next.includes(x));
    const r = await api(`/api/clinic/${clinicId}/staff`, "PATCH", { mobile: n.mobile, doctorIds: everyone ? null : next });
    if (!r.ok) setMsg(err(r.error));
    void load();
  }

  if (nurses.length === 0) return <Card title={t("nursesForDoctor")}><p className="hint warn">{t("noNurseYet")}</p></Card>;
  const covered = nurses.some((n) => !n.doctor_ids || n.doctor_ids.includes(doctorId));
  return (
    <Card title={t("nursesForDoctor")}>
      {nurses.map((n) => (
        <label className="check" key={n.mobile}>
          <input type="checkbox" checked={!n.doctor_ids || n.doctor_ids.includes(doctorId)} onChange={() => toggle(n)} />
          <span>{n.name || n.mobile}{!n.doctor_ids ? ` (${t("allDoctors")})` : ""}</span>
        </label>
      ))}
      {!covered && <p className="hint warn">{t("noNurseThis")}</p>}
      <Msg text={msg} />
    </Card>
  );
}
