"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useApp } from "./AppProvider";
import { NoticeBell } from "./PatientNav";
import StaffTabs from "./StaffTabs";

export function Bar({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  const { t } = useApp();
  return (
    <header className="bar">
      {back ? (
        <Link className="ib" href={back} aria-label={t("back")}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
        </Link>
      ) : (
        <img className="logo" src="/brand/icon.svg" alt="" />
      )}
      <h1>{title}</h1>
      {right}
    </header>
  );
}

export function Page({ title, back, right, tabs, bottom, children }: { title: string; back?: string; right?: ReactNode; tabs?: string; bottom?: ReactNode; children: ReactNode }) {
  return (
    <>
      <Bar title={title} back={back} right={right ?? (tabs ? <NoticeBell url={`/api/clinic/${tabs}/notifications`} /> : undefined)} />
      <main className={"wrap" + (tabs || bottom ? " withtabs" : "")}>{children}</main>
      {tabs && <StaffTabs id={tabs} />}
      {bottom}
    </>
  );
}

export function Card({ title, children, tone }: { title?: string; children: ReactNode; tone?: "warn" | "ok" | "info" }) {
  return (
    <section className={"card" + (tone ? " " + tone : "")}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}

export function Msg({ text, ok }: { text: string | null; ok?: boolean }) {
  return text ? <p className={ok ? "okmsg" : "err"} role="alert">{text}</p> : null;
}

/** A status message (paused, closed, leave, break): icon, a short title, a line under it, and an optional button. */
export function Notice({ icon, title, text, children }: { icon: string; title: string; text?: string | null; children?: ReactNode }) {
  return (
    <div className="note" role="status">
      <i aria-hidden="true">{icon}</i>
      <div><b>{title}</b>{text && <p>{text}</p>}</div>
      {children}
    </div>
  );
}

/** Why a day has no times (clinic closed, leave, day off): a box in the middle, easy to see. */
export function DayNote({ icon, title, text }: { icon: string; title: string; text?: string | null }) {
  return (
    <div className="daynote">
      <span aria-hidden="true">{icon}</span>
      <b>{title}</b>
      {text && <p>{text}</p>}
    </div>
  );
}

/** Turns an error code from the server into a sentence in the chosen language. */
export function useErr() {
  const { t } = useApp();
  return (code: string | null): string | null => (code ? t("e_" + code) : null);
}

export type SkeletonKind = "list" | "lines" | "queue" | "desk" | "admin" | "form" | "token" | "stats" | "calendar" | "poster" | "slots";

const many = (n: number, el: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => el(i));
const box = (cls: string, key?: number) => <span key={key} className={"skelbox " + cls} />;

/** Placeholders while a page loads, each in the shape of what is coming. */
export function Skeleton({ rows = 3, kind = "list" }: { rows?: number; kind?: SkeletonKind }) {
  const row = (i: number) => (
    <div key={i} className="skelrow">
      {box("sq")}
      <span className="skelcol">{box("")}{box("short")}</span>
    </div>
  );
  const field = (i: number) => <div key={i} className="skelcol">{box("lbl")}{box("field")}</div>;
  const card = (children: ReactNode) => <div className="skelcard">{children}</div>;
  const body: Record<SkeletonKind, () => ReactNode> = {
    list: () => many(rows, row),
    lines: () => card(many(rows, (i) => <span key={i} className="skelcol">{box("")}{box("short")}</span>)),
    queue: () => (
      <>
        <div className="skelgrid three">{many(3, (i) => box("chip", i))}</div>
        {card(<>{box("lbl mid")}{box("num mid")}{box("field")}</>)}
        {many(3, row)}
      </>
    ),
    // the desk under the doctor tabs: add patient, now serving, the list
    desk: () => (
      <>
        {card(<>{box("title")}<div className="skelgrid two">{many(2, field)}</div>{box("field")}{box("field")}</>)}
        <div className="skelcard dark">
          {box("lbl")}
          <div className="skelline">{box("round")}<span className="skelcol">{box("")}{box("short")}</span></div>
          {box("field")}
        </div>
        {card(<>{box("field")}{many(3, (i) => <div key={i} className="skelline">{box("sq")}<span className="skelcol">{box("")}{box("short")}</span></div>)}</>)}
      </>
    ),
    admin: () => (
      <>
        <div className="skelgrid three">{many(6, (i) => box("tile", i))}</div>
        {box("field")}
        {many(3, row)}
      </>
    ),
    form: () => card(<>{box("title")}{many(5, field)}{box("field")}</>),
    token: () => card(<>{box("short mid")}{box("lbl mid")}{box("num mid")}{box("short mid")}<div className="skelgrid three">{many(3, (i) => box("tile", i))}</div></>),
    stats: () => (
      <>
        <div className="skelgrid two">{many(2, (i) => box("chip", i))}</div>
        <div className="skelgrid two">{many(4, (i) => box("tile tall", i))}</div>
        {card(<>{box("title")}{many(4, (i) => box("", i))}</>)}
      </>
    ),
    calendar: () => card(<>{box("title")}<div className="skelgrid seven">{many(35, (i) => box("day", i))}</div>{box("field")}</>),
    poster: () => card(<>{box("title mid")}{box("qrbox mid")}{box("short mid")}</>),
    slots: () => <div className="skelgrid four">{many(12, (i) => box("field", i))}</div>,
  };
  return (
    <div className="skel" role="status" aria-busy="true" aria-live="polite">
      {body[kind]()}
    </div>
  );
}

/** "Show more" for long lists: the list only loads the next page when the person asks for it. */
export function MoreButton({ onClick, busy, label }: { onClick: () => void; busy?: boolean; label: string }) {
  return (
    <button className="btn ghost full" onClick={onClick} disabled={busy} aria-busy={busy}>
      {busy ? "…" : label}
    </button>
  );
}
