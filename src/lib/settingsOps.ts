import { cached, forget } from "./cache.ts";
import { readSetting, writeSetting } from "./db.ts";
import { cleanRefresh, type RefreshTimes } from "./refresh.ts";
import { cleanTv, type TvConfig } from "./tv.ts";

const KEY = "refresh-times";
const tvKey = (clinicId: number) => `tv-${clinicId}`;

/** Read at most once a minute. If it cannot be read, the defaults are used. */
export function refreshTimes(): Promise<RefreshTimes> {
  return cached(KEY, 60_000, async () => cleanRefresh(JSON.parse((await readSetting(KEY)) ?? "null"))).catch(() => cleanRefresh(null));
}

export async function saveRefreshTimes(v: unknown): Promise<RefreshTimes> {
  const times = cleanRefresh(v);
  await writeSetting(KEY, JSON.stringify(times));
  forget(KEY);
  return times;
}

export function tvConfig(clinicId: number): Promise<TvConfig> {
  return cached(tvKey(clinicId), 60_000, async () => cleanTv(JSON.parse((await readSetting(tvKey(clinicId))) ?? "null"))).catch(() => cleanTv(null));
}

export async function saveTvConfig(clinicId: number, v: unknown): Promise<TvConfig> {
  const tv = cleanTv(v);
  await writeSetting(tvKey(clinicId), JSON.stringify(tv));
  forget(tvKey(clinicId));
  return tv;
}
