import { cached, forget } from "./cache.ts";
import { readSetting, writeSetting } from "./db.ts";
import { cleanMaintenance, type Maintenance } from "./maintenance.ts";

const KEY = "maintenance";

/** Read at most once in 15 seconds. If it cannot be read the site stays open. */
export const maintenance = (): Promise<Maintenance> =>
  cached(KEY, 15_000, async () => cleanMaintenance(JSON.parse((await readSetting(KEY)) ?? "null"))).catch(() => cleanMaintenance(null));

export async function saveMaintenance(m: Maintenance): Promise<void> {
  await writeSetting(KEY, JSON.stringify(m));
  forget(KEY);
}
