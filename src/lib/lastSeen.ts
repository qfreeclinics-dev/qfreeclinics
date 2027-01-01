// When did this clinic's owner, doctors and nurses last use the app? Shown to the super admin.
// A login lasts 60 days, so the time of the login itself would say little: every use of a clinic screen counts.
import { readSettingsLike, writeSetting } from "./db.ts";

export type SeenRole = "owner" | "doctor" | "nurse";
export type LastSeen = Partial<Record<SeenRole, string>>;

const written = new Map<string, number>();

/** Saved at most once in 5 minutes per person; a problem here never stops the request. */
export async function noteSeen(clinicId: number, role: SeenRole, mobile: string, nowMs = Date.now()): Promise<void> {
  const who = `${clinicId}:${mobile}`;
  if (nowMs - (written.get(who) ?? 0) < 5 * 60_000) return;
  written.set(who, nowMs);
  await writeSetting(`seen-${clinicId}-${role}`, new Date(nowMs).toISOString()).catch((e) => console.error("last seen not saved", e));
}

export async function lastSeenByClinic(): Promise<Map<number, LastSeen>> {
  const out = new Map<number, LastSeen>();
  for (const { key, value } of await readSettingsLike("seen-*")) {
    const [, id, role] = key.split("-");
    out.set(Number(id), { ...out.get(Number(id)), [role]: value });
  }
  return out;
}
