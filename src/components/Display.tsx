"use client";
import { tokenNo } from "@/lib/numbering";
import { useEffect, useRef, useState } from "react";
import { usePoll } from "./client";
import { useApp } from "./AppProvider";
import type { ClinicView } from "@/lib/types";

/** Waiting-room TV: one big card per doctor. A beep plays when a new number is called (tap the bell once to allow sound). */
export default function Display({ slug }: { slug: string }) {
  const { t } = useApp();
  const [ms, setMs] = useState(5000);
  const { data, error } = usePoll<ClinicView>(`/api/public/clinic/${slug}`, ms);
  useEffect(() => {
    if (data?.tv) setMs(data.tv.sec * 1000);
  }, [data?.tv]);
  const [sound, setSound] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const prev = useRef<Record<number, number | null>>({});

  useEffect(() => {
    if (!data) return;
    let beep = false;
    for (const d of data.doctors) {
      if (d.id in prev.current && d.serving !== null && d.serving !== prev.current[d.id]) beep = true;
      prev.current[d.id] = d.serving;
    }
    if (beep && sound && ctx.current) {
      const ac = ctx.current;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.value = 880;
      g.gain.value = 0.2;
      o.connect(g);
      g.connect(ac.destination);
      o.start();
      o.stop(ac.currentTime + 0.5);
    }
  }, [data, sound]);

  function toggleSound() {
    if (!sound && !ctx.current) ctx.current = new AudioContext();
    setSound(!sound);
  }

  if (!data) return <div className="tv"><p>{error ? t("e_" + error) : t("loading")}</p></div>;
  if (!data.tv?.on) return <div className="tv"><h1>{data.name}</h1><p>{t("tvOff")}</p><span /></div>;
  return (
    <div className="tv">
      <header>
        <h1>{data.name}</h1>
      </header>
      <div className="tvgrid">
        {data.doctors.map((d) => (
          <section key={d.id} className="tvcard">
            <p className="lab">{d.name}{d.speciality ? ` · ${d.speciality}` : ""}</p>
            <div className="tvnum">{d.state === "closed" ? "–" : d.serving === null ? "–" : tokenNo(d.serving)}</div>
            {d.state !== "closed" && d.servingExtra && <p className="lab">{t("extraPill")}</p>}
            <div className="tvnext">
              {d.state !== "open" ? <em>{t("state_" + d.state)}</em> : d.next.length ? d.next.map((n) => <span key={n}>{tokenNo(n)}</span>) : <em>{t("nobodyWaiting")}</em>}
            </div>
            <p className="lab small">{t("waitingN", { n: d.waiting })}</p>
          </section>
        ))}
      </div>
      <footer>
        <span>{t("nowServing")}</span>
        <button className="ib" onClick={toggleSound} aria-pressed={sound}>{sound ? "🔔" : "🔕"}</button>
      </footer>
    </div>
  );
}
