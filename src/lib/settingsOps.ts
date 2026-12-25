import { cached, forget } from "./cache.ts";
import { readSetting, writeSetting } from "./db.ts";
import { cleanRefresh, type RefreshTimes } from "./refresh.ts";

const KEY = "refresh-times";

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
