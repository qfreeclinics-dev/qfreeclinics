"use client";
import { dmy } from "@/lib/time";
import { useCallback, useEffect, useState } from "react";

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T;
  error: string | null;
}

// The button tapped last. While a save it started is running, it shows a spinner and cannot be tapped again.
let tapped: { el: HTMLElement; at: number } | null = null;
if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    const el = (e.target as Element).closest<HTMLElement>("button, .btn");
    if (el && !el.closest("dialog")) tapped = { el, at: Date.now() };
  }, true);
}
const running = new WeakMap<HTMLElement, number>();

function showBusy(): () => void {
  // a minute, because picking a logo or answering "are you sure?" comes between the tap and the save
  const el = tapped && Date.now() - tapped.at < 60000 && tapped.el.isConnected ? tapped.el : null;
  if (!el) return () => {};
  running.set(el, (running.get(el) ?? 0) + 1);
  el.setAttribute("aria-busy", "true");
  return () => {
    const left = (running.get(el) ?? 1) - 1;
    running.set(el, left);
    if (!left) el.removeAttribute("aria-busy");
  };
}

/** Reloads once, so the server can show the maintenance page. Not again for a minute, so it can never loop. */
function showMaintenance(): void {
  try {
    if (Date.now() - Number(sessionStorage.getItem("ct_maint") ?? 0) < 60000) return;
    sessionStorage.setItem("ct_maint", String(Date.now()));
    window.location.reload();
  } catch {
    /* storage blocked: the error text is shown instead */
  }
}

export async function api<T = Record<string, unknown>>(url: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<ApiResult<T>> {
  const done = method === "GET" ? null : showBusy();
  try {
    const res = await fetch(url, {
      method,
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = {} as T;
    try {
      data = (await res.json()) as T;
    } catch {
      /* empty body */
    }
    const err = (data as { error?: unknown }).error;
    if (err === "MAINTENANCE") showMaintenance();
    return { ok: res.ok, status: res.status, data, error: res.ok ? null : typeof err === "string" ? err : "SERVER" };
  } catch {
    return { ok: false, status: 0, data: {} as T, error: "NETWORK" };
  } finally {
    done?.();
  }
}

// What each address answered last, kept while the app is open: going back to a screen shows it at once,
// and the fresh answer replaces it a moment later. Logout reloads the app, which empties this.
const seen = new Map<string, unknown>();

/** Loads a URL now and then again every `ms` milliseconds while the page is visible. */
export function usePoll<T>(url: string | null, ms: number) {
  const [data, setData] = useState<T | null>(() => (url ? ((seen.get(url) as T | undefined) ?? null) : null));
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!url) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (seen.has(url)) setData(seen.get(url) as T);
    const run = async () => {
      if (document.visibilityState === "visible") {
        const r = await api<T>(url);
        if (stop) return;
        if (r.ok) {
          seen.set(url, r.data);
          setData(r.data);
          setError(null);
        } else {
          // no longer allowed to see it: the kept answer goes too
          if (r.status === 401 || r.status === 403 || r.status === 404) seen.delete(url);
          setError(r.error);
        }
      }
      if (!stop) timer = setTimeout(run, ms);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        void run();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    void run();
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url, ms, tick]);

  const reload = useCallback(() => setTick((x) => x + 1), []);
  return { data, error, reload };
}

/** Only same-site paths are allowed after login. */
export const safeNext = (n: string | null | undefined): string => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/clinic");

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "Thu 31-12-2026" for an ISO date. */
export function dayLabel(day: string): string {
  return `${WEEK[new Date(day + "T00:00:00Z").getUTCDay()]} ${dmy(day)}`;
}
export const weekdayName = (i: number) => WEEK[i];

/** Shrinks a picked image file to at most 256 px and returns it as a small data URL (png, or jpeg when png is too big). */
export async function resizeImage(file: File, max = 512, limit = 140_000): Promise<string | null> {
  // A square picture (the logo is also the app icon on the phone's home screen): the image is fitted inside a white square.
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    URL.revokeObjectURL(url);
    for (const size of [max, 384, 256]) {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const g = c.getContext("2d");
      if (!g) return null;
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, size, size);
      const k = Math.min(size / img.width, size / img.height);
      const w = Math.max(1, Math.round(img.width * k));
      const h = Math.max(1, Math.round(img.height * k));
      g.drawImage(img, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
      for (const [type, q] of [["image/png", undefined], ["image/jpeg", 0.9], ["image/jpeg", 0.75]] as const) {
        const out = c.toDataURL(type, q);
        if (out.length < limit * 1.33) return out;
      }
    }
    return null;
  } catch {
    return null;
  }
}
