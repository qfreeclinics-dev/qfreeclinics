"use client";
import Link from "next/link";
import { dayLabel } from "./client";
import { useApp } from "./AppProvider";
import { useMyVisits, type MyVisit } from "./useMyVisits";
import { addDays, todayIST } from "@/lib/time";

/** On the clinic page: only the visits of the next 7 days, as a short list. Everything else is on the "Next visit" page. */
export default function PatientNextVisits({ slug, doctors, onBook }: { slug: string; doctors: { id: number; name: string; advanceDays: number }[]; onBook: (v: MyVisit) => void }) {
  const { t } = useApp();
  const { data } = useMyVisits(slug);
  const today = todayIST();
  const coming = data?.ready ? data.visits.filter((v) => !v.booked && v.dueOn <= addDays(today, 7)).slice(0, 3) : [];
  if (!coming.length) return null;
  return (
    <section className="nv-card">
      <small>{t("nvList")}</small>
      {coming.map((v) => {
        const d = doctors.find((x) => x.id === v.doctorId);
        // booking opens only some days before; until then the row just says when
        const open = d && addDays(v.dueOn, -Math.min(d.advanceDays, 14)) <= today;
        return (
          <div key={v.id} className="nv-line">
            <Link href={`/next-visits?c=${slug}`}><b>{dayLabel(v.dueOn)}</b><small>{[v.reason, d?.name, v.name].filter(Boolean).join(" · ")}</small></Link>
            {open ? <button type="button" className="btn sm" onClick={() => onBook(v)}>{t("nvBook")}</button> : <em aria-hidden="true">›</em>}
          </div>
        );
      })}
    </section>
  );
}
