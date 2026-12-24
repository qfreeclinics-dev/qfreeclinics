"use client";
import { useState } from "react";
import { api, resizeImage } from "./client";
import { useApp } from "./AppProvider";
import { Msg, useErr } from "./ui";

/** Pick a picture, shrink it in the browser, upload it as the clinic logo. `slug` + `version` show the current one. */
export default function LogoUpload({ clinicId, slug, version, onChange }: { clinicId: number; slug: string; version: number; onChange: () => void }) {
  const { t } = useApp();
  const err = useErr();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    const data = await resizeImage(file);
    if (!data) {
      setBusy(false);
      setMsg(t("logoBad"));
      return;
    }
    const r = await api(`/api/clinic/${clinicId}/logo`, "POST", { logo: data });
    setBusy(false);
    if (r.ok) onChange();
    else setMsg(err(r.error));
  }

  async function remove() {
    setBusy(true);
    await api(`/api/clinic/${clinicId}/logo`, "POST", { logo: null });
    setBusy(false);
    onChange();
  }

  return (
    <div className="hero">
      {version > 0 ? <img src={`/api/public/clinic/${slug}/logo?v=${version}`} alt="" /> : <div className="nologo">＋</div>}
      <div className="fileactions">
        <label className="btn sm ghost filebtn">
          {version > 0 ? t("changeLogo") : t("addLogo")}
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy} onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        {version > 0 && <button type="button" className="btn sm ghost iconbtn" disabled={busy} onClick={remove} aria-label={t("removePicture")}>✕</button>}
        <Msg text={msg} />
      </div>
    </div>
  );
}
