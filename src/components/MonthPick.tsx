"use client";
import { useState } from "react";
import { weekdayName } from "./client";
import { addDays } from "@/lib/time";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * A month calendar where many dates can be tapped. `marks` colours dates that already have something (class names: l_pending,
 * l_approved, l_closed); marked dates and dates outside today..last cannot be picked.
 */
export default function MonthPick({ today, last, picked, onToggle, marks = {} }: { today: string; last: string; picked: string[]; onToggle: (d: string) => void; marks?: Record<string, string> }) {
  const [month, setMonth] = useState({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 });
  const first = `${month.y}-${String(month.m + 1).padStart(2, "0")}-01`;
  const lead = new Date(first + "T00:00:00Z").getUTCDay();
  const dim = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: dim }, (_, i) => addDays(first, i))];
  const prevOk = first > today.slice(0, 7) + "-01";
  const nextOk = addDays(first, dim) <= last;
  const shift = (n: number) => setMonth(({ y, m }) => { const x = m + n; return { y: y + Math.floor(x / 12), m: ((x % 12) + 12) % 12 }; });
  return (
    <>
      <div className="monthbar">
        <button type="button" className="btn sm ghost" disabled={!prevOk} onClick={() => shift(-1)} aria-label="previous month">‹</button>
        <b>{MONTHS[month.m]} {month.y}</b>
        <button type="button" className="btn sm ghost" disabled={!nextOk} onClick={() => shift(1)} aria-label="next month">›</button>
      </div>
      <div className="cal head">{[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i}>{weekdayName(i)}</span>)}</div>
      <div className="cal">
        {cells.map((d, i) => {
          if (!d) return <span key={"b" + i} />;
          const mark = marks[d];
          const off = d < today || d > last || Boolean(mark);
          const sel = picked.includes(d);
          return (
            <button key={d} type="button" disabled={off} className={`cd${sel ? " picked" : ""}${mark ? " " + mark : ""}${d === today ? " today" : ""}`} aria-pressed={sel} onClick={() => onToggle(d)}>
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </>
  );
}
