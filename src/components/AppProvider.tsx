"use client";
import { createContext, useContext, type ReactNode } from "react";
import { translate } from "@/lib/i18n";
import { useMissingFields } from "./useMissingFields";

interface Ctx {
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const ctx: Ctx = { t: translate };
const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  useMissingFields();
  return <AppCtx.Provider value={ctx}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("AppProvider is missing");
  return c;
}
