"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./client";

export interface MyVisit { id: number; doctorId: number; name: string; dueOn: string; reason: string | null; booked: boolean }
export interface MyVisits { ready: boolean; visits: MyVisit[] }

// the menu and the page ask at the same moment: one request serves both
const asking = new Map<string, Promise<MyVisits | null>>();
const known = new Map<string, MyVisits>();
// the menu and the page show the same answer, so a change made on the page moves the menu's dot too
const listeners = new Set<(slug: string, data: MyVisits) => void>();

function ask(slug: string) {
  let p = asking.get(slug);
  if (!p) {
    p = api<MyVisits>(`/api/my/next-visits?clinic=${slug}`).then((r) => {
      asking.delete(slug);
      if (r.ok) {
        known.set(slug, r.data);
        listeners.forEach((tell) => tell(slug, r.data));
      }
      return r.ok ? r.data : null;
    });
    asking.set(slug, p);
  }
  return p;
}

/** The logged-in patient's next visits at one clinic. null until known. */
export function useMyVisits(slug: string | null) {
  const [data, setData] = useState<MyVisits | null>(() => (slug ? known.get(slug) ?? null : null));
  const load = useCallback(async () => {
    if (slug) await ask(slug);
  }, [slug]);
  useEffect(() => {
    const hear = (of: string, next: MyVisits) => {
      if (of === slug) setData(next);
    };
    listeners.add(hear);
    void load();
    return () => void listeners.delete(hear);
  }, [slug, load]);
  return { data, load };
}
