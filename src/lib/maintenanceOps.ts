import { to12 } from "./time12.ts";
import { cached, forget } from "./cache.ts";
import { deleteSub, listClinics, readSetting, subsOfMobile, writeSetting } from "./db.ts";
import { cleanMaintenance, underMaintenance, type Maintenance } from "./maintenance.ts";
import { pushConfigured, sendPush } from "./push.ts";
import { istParts } from "./slots.ts";
import { dmy } from "./time.ts";

const KEY = "maintenance";

/** Read at most once in 15 seconds. If it cannot be read the site stays open. */
export const maintenance = (): Promise<Maintenance> =>
  cached(KEY, 15_000, async () => cleanMaintenance(JSON.parse((await readSetting(KEY)) ?? "null"))).catch(() => cleanMaintenance(null));

export async function saveMaintenance(m: Maintenance): Promise<void> {
  await writeSetting(KEY, JSON.stringify(m));
  forget(KEY);
}

/** The stored value, not the kept copy: used before a change. */
export const readMaintenance = async (): Promise<Maintenance> => cleanMaintenance(JSON.parse((await readSetting(KEY)) ?? "null"));

/** Push to every clinic owner: the site closed for maintenance, or it is open again. */
export async function tellOwners(m: Maintenance): Promise<void> {
  if (!pushConfigured()) return;
  const back = m.until ? istParts(m.until) : null;
  const payload = m.on
    ? { title: "QFree Clinics is under maintenance", body: `Booking and clinic screens are closed for a short while.${back ? ` Back on ${dmy(back.day)} at ${to12(back.time)}.` : ""}`, url: "/clinic", tag: "maintenance" }
    : { title: "QFree Clinics is back", body: "The maintenance is over. You can use the app again.", url: "/clinic", tag: "maintenance" };
  for (const mobile of new Set((await listClinics()).map((c) => c.owner_mobile))) {
    try {
      for (const sub of await subsOfMobile(mobile)) if ((await sendPush(sub, payload)) === "gone") await deleteSub(sub.endpoint);
    } catch (e) {
      console.error("maintenance push failed", e); // the other owners still get theirs
    }
  }
}

/** When the given time has passed: switches maintenance off and tells the owners. */
export async function endIfOver(): Promise<void> {
  const m = await readMaintenance();
  if (!m.on || underMaintenance(m)) return;
  const off = { ...m, on: false, until: "" };
  await saveMaintenance(off);
  await tellOwners(off);
}
