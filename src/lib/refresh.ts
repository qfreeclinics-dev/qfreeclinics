// How often the screens ask the server for news, in seconds. The super admin changes these.
export interface RefreshTimes {
  /** staff queue screen */
  staff: number;
  /** patient's clinic page */
  clinic: number;
  /** patient's token page: the fastest it may ask. It already asks less often when the turn is far away. */
  token: number;
}

export const REFRESH_CHOICES = [5, 10, 15, 20, 30, 60];
export const REFRESH_DEFAULTS: RefreshTimes = { staff: 20, clinic: 20, token: 5 };

/** Keeps only allowed values; anything else falls back to the default. */
export function cleanRefresh(v: unknown): RefreshTimes {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const pick = (k: keyof RefreshTimes) => (REFRESH_CHOICES.includes(Number(o[k])) ? Number(o[k]) : REFRESH_DEFAULTS[k]);
  return { staff: pick("staff"), clinic: pick("clinic"), token: pick("token") };
}
