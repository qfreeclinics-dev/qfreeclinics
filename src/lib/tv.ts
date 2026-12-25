import { REFRESH_CHOICES } from "./refresh.ts";

// The waiting-room TV screen. The super admin switches it on for each clinic and picks how often it refreshes.
export interface TvConfig {
  on: boolean;
  /** seconds between refreshes */
  sec: number;
}

export const TV_DEFAULTS: TvConfig = { on: false, sec: 5 };

export function cleanTv(v: unknown): TvConfig {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { on: o.on === true, sec: REFRESH_CHOICES.includes(Number(o.sec)) ? Number(o.sec) : TV_DEFAULTS.sec };
}
