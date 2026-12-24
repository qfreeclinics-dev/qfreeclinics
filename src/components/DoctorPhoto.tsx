"use client";
import { useState } from "react";
import { api, resizeImage } from "./client";
import { useApp } from "./AppProvider";
import { Msg, useErr } from "./ui";

/** A doctor's profile picture: pick a photo, it is shrunk in the browser and uploaded. The owner or the doctor can do it. */
export default function DoctorPhoto({ clinicId, doctorId, name, version, onChange }: { clinicId: string; doctorId: number; name: string; version: number; onChange: () => void }) {
  const { t } = useApp();
  const err = useErr();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    const data = await resizeImage(file, 384);
    if (!data) {
      setBusy(false);
      return setMsg(t("logoBad"));
    }
    const r = await api(`/api/clinic/${clinicId}/doctors/${doctorId}/photo`, "POST", { photo: data });
    setBusy(false);
    if (r.ok) onChange();
    else setMsg(err(r.error));
  }

  async function remove() {
    setBusy(true);
    await api(`/api/clinic/${clinicId}/doctors/${doctorId}/photo`, "POST", { photo: null });
    setBusy(false);
    onChange();
  }

  return (
    <div className="photoedit">
      <div className="avatar" aria-hidden="true">
        {version > 0 ? <img loading="lazy" decoding="async" src={`/api/public/doctor/${doctorId}/photo?v=${version}`} alt="" /> : name.replace(/^dr\.?\s*/i, "").trim().slice(0, 1).toUpperCase()}
      </div>
      <div className="fileactions">
        <label className="btn sm ghost filebtn">
          {version > 0 ? t("changePhoto") : t("addPhoto")}
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy} onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        {version > 0 && <button type="button" className="btn sm ghost iconbtn" disabled={busy} onClick={remove} aria-label={t("removePicture")}>✕</button>}
        <Msg text={msg} />
      </div>
    </div>
  );
}
