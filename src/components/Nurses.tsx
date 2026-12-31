"use client";
import GenderSelect from "./GenderSelect";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "./client";
import { useApp } from "./AppProvider";
import { Card, Msg, Page, useErr, Skeleton } from "./ui";
import { ask } from "./ask";
import type { StaffView } from "@/lib/types";
import { mobileInput } from "@/lib/validate";

interface Staff { mobile: string; name: string | null; role: "owner" | "nurse" | "doctor"; active: boolean; doctor_ids: number[] | null; gender?: string | null }
interface Doc { id: number; name: string }

export default function Nurses({ id }: { id: string }) {
  const { t } = useApp();
  const err = useErr();
  const router = useRouter();
  const [view, setView] = useState<StaffView | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [maxN, setMaxN] = useState(0);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [uncovered, setUncovered] = useState<Doc[]>([]);
  const [allDocs, setAllDocs] = useState(true);
  const [pick, setPick] = useState<number[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [sName, setSName] = useState("");
  const [sMobile, setSMobile] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [gender, setGender] = useState("female");
  const [editGender, setEditGender] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  async function loadStaff() {
    const r = await api<{ staff: Staff[]; maxNurses: number; doctors: Doc[]; uncovered: Doc[] }>(`/api/clinic/${id}/staff`);
    if (r.ok) {
      setStaff(r.data.staff);
      setMaxN(r.data.maxNurses);
      setDocs(r.data.doctors);
      setUncovered(r.data.uncovered);
    }
  }

  useEffect(() => {
    void (async () => {
      const r = await api<StaffView>(`/api/clinic/${id}/queue`);
      if (r.error === "LOGIN_REQUIRED") return router.replace(`/login?next=/clinic/${id}/nurses`);
      if (!r.ok) return setMsg(err(r.error));
      setView(r.data);
      if (r.data.role === "owner" || r.data.role === "super") void loadStaff();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);


  async function addNurse(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!allDocs && pick.length === 0) return setMsg(t("pickDoctorFirst"));
    const r = await api(`/api/clinic/${id}/staff`, "POST", { mobile: sMobile, name: sName, gender, doctorIds: allDocs ? null : pick });
    if (r.ok) {
      setSName("");
      setSMobile("");
      setGender("female");
      setAllDocs(true);
      setPick([]);
      void loadStaff();
    } else setMsg(err(r.error));
  }

  async function saveAssign(mobile: string) {
    if (!allDocs && pick.length === 0) return setMsg(t("pickDoctorFirst"));
    const r = await api(`/api/clinic/${id}/staff`, "PATCH", { mobile, doctorIds: allDocs ? null : pick });
    if (!r.ok) return setMsg(err(r.error));
    setEditing(null);
    void loadStaff();
  }

  function startEdit(n: Staff) {
    setRenaming(null);
    setEditing(n.mobile);
    setAllDocs(!n.doctor_ids);
    setPick(n.doctor_ids ?? []);
  }

  function startRename(n: Staff) {
    // the assign boxes are shared with the add form, so put them back to "all doctors"
    setEditing(null);
    setAllDocs(true);
    setPick([]);
    setMsg(null);
    setRenaming(n.mobile);
    setEditName(n.name ?? "");
    setEditGender(n.gender ?? "female");
  }

  async function saveDetails(e: FormEvent, mobile: string) {
    e.preventDefault();
    setMsg(null);
    const r = await api(`/api/clinic/${id}/staff`, "PATCH", { mobile, name: editName, gender: editGender });
    if (!r.ok) return setMsg(err(r.error));
    setRenaming(null);
    void loadStaff();
  }

  const toggle = (did: number) => setPick((p) => (p.includes(did) ? p.filter((x) => x !== did) : [...p, did]));

  const assignBox = (
    <div className="assign">
      <label className="check"><input type="checkbox" checked={allDocs} onChange={(e) => setAllDocs(e.target.checked)} /><span>{t("allDoctors")}</span></label>
      {!allDocs && docs.map((d) => (
        <label className="check" key={d.id}><input type="checkbox" checked={pick.includes(d.id)} onChange={() => toggle(d.id)} /><span>{d.name}</span></label>
      ))}
    </div>
  );

  async function removeNurse(mobile: string) {
    if (!(await ask(t("confirmRemove"), { yes: t("askRemove"), danger: true }))) return;
    await api(`/api/clinic/${id}/staff`, "DELETE", { mobile });
    void loadStaff();
  }

  if (!view) return <Page title={t("nursesTitle")} tabs={id} back={`/clinic/${id}`}>{msg ? <Msg text={msg} /> : <Skeleton />}</Page>;
  if (view.role !== "owner" && view.role !== "super") return <Page title={t("nursesTitle")} tabs={id} back={`/clinic/${id}`}><Card><p>{t("ownerOnly")}</p></Card></Page>;
  const nurses = staff.filter((s) => s.role === "nurse");
  const full = nurses.length >= maxN;
  const doctorNames = (n: Staff) => (n.doctor_ids ? docs.filter((d) => n.doctor_ids?.includes(d.id)).map((d) => d.name) : [t("allDoctors")]);

  // one box per nurse: who they are, their doctors, then what can be done
  const nurseRow = (s: (typeof nurses)[number]) => (
    <li className="qrow" key={s.mobile}>
      <div className="qtop">
        <div className="avatar" aria-hidden="true">{(s.name || "N").trim().slice(0, 1).toUpperCase()}</div>
        <div className="who">
          <b>{s.name || s.mobile}</b>
          <small><a href={`tel:${s.mobile}`}>📞 {s.mobile}</a>{s.gender ? ` · ${t("g_" + s.gender)}` : ""}</small>
        </div>
        {!s.active && <span className="pill suspended">{t("inactive")}</span>}
      </div>
      <div className="chips">{doctorNames(s).map((n) => <span className="pill" key={n}>🩺 {n}</span>)}</div>

      {editing === s.mobile ? (
        <div className="panel">
          <b>{t("nurseDoctors")}</b>
          {assignBox}
          <Msg text={msg} />
          <div className="two">
            <button className="btn sm" onClick={() => saveAssign(s.mobile)}>{t("save")}</button>
            <button className="btn sm ghost" onClick={() => setEditing(null)}>{t("cancel")}</button>
          </div>
        </div>
      ) : renaming === s.mobile ? (
        <form className="panel" onSubmit={(e) => saveDetails(e, s.mobile)}>
          <label>{t("name")}<input value={editName} onChange={(e) => setEditName(e.target.value)} minLength={2} maxLength={40} /></label>
          <GenderSelect value={editGender} onChange={setEditGender} />
          <Msg text={msg} />
          <div className="two">
            <button className="btn sm">{t("save")}</button>
            <button type="button" className="btn sm ghost" onClick={() => setRenaming(null)}>{t("cancel")}</button>
          </div>
        </form>
      ) : (
        <div className="qacts">
          <button className="btn sm ghost" onClick={() => startRename(s)}>✎ {t("edit")}</button>
          <button className="btn sm ghost" onClick={() => startEdit(s)}>🩺 {t("assign")}</button>
          <button className="btn sm ghost danger" onClick={() => removeNurse(s.mobile)}>✕ {t("nurseRemove")}</button>
        </div>
      )}
    </li>
  );

  const active = nurses.filter((n) => n.active);
  const inactive = nurses.filter((n) => !n.active);
  return (
    <Page title={t("nursesTitle")} tabs={id} back={`/clinic/${id}`}>
      <Card title={t("nursesUsed", { n: active.length, m: maxN })}>
        {uncovered.length > 0 && <p className="hint warn">{t("noNurseFor", { names: uncovered.map((d) => d.name).join(", ") })}</p>}
        {active.length ? <ul className="list">{active.map(nurseRow)}</ul> : <p className="muted">{t("noNursesAdded")}</p>}
        {inactive.length > 0 && (
          <>
            <h2>{t("removedNurses")}</h2>
            <ul className="list">{inactive.map(nurseRow)}</ul>
            <p className="hint">{t("inactiveNurseHint")}</p>
          </>
        )}
      </Card>

      <Card title={t("addNurse")}>
        {full ? (
          <p className="hint">{t("limitFullHint")}</p>
        ) : (
          <form onSubmit={addNurse}>
            <label>{t("name")}<input value={sName} onChange={(e) => setSName(e.target.value)} maxLength={40} /></label>
            <label>{t("mobile")}<input required inputMode="numeric" value={sMobile} onChange={(e) => setSMobile(mobileInput(e.target.value))} minLength={10} /></label>
            <GenderSelect value={gender} onChange={setGender} />
            {/* the same tick boxes are used above while a nurse's doctors are being changed */}
            {editing === null && (
              <div className="panel">
                <b>{t("nurseDoctors")}</b>
                {assignBox}
              </div>
            )}
            {editing === null && renaming === null && <Msg text={msg} />}
            <button className="btn full">{t("addNurse")}</button>
          </form>
        )}
        <p className="hint">{t("nurseHint")}</p>
      </Card>
    </Page>
  );
}
