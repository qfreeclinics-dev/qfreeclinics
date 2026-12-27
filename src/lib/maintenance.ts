// "Under maintenance": switched on by the super admin, optionally until a date and time,
// while the clinics listed for testing keep working.
import { isSlug } from "./validate.ts";

export interface Maintenance {
  on: boolean;
  /** ISO time when the site opens again by itself. "" = stays until switched off. */
  until: string;
  /** Codes (slugs) of clinics that keep working, for testing. */
  testers: string[];
}

export function cleanMaintenance(v: unknown): Maintenance {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const until = typeof x.until === "string" && !Number.isNaN(Date.parse(x.until)) ? new Date(x.until).toISOString() : "";
  const list = Array.isArray(x.testers) ? x.testers.join(",") : typeof x.testers === "string" ? x.testers : "";
  const testers = [...new Set(list.split(",").map((s) => s.trim().toLowerCase()).filter(isSlug))];
  return { on: x.on === true, until, testers };
}

export const underMaintenance = (m: Maintenance, nowMs: number = Date.now()) => m.on && (!m.until || nowMs < Date.parse(m.until));

/** What a path belongs to, so that a testing clinic can be told apart. null = not about one clinic. */
export function pathTarget(path: string): { slug: string } | { clinicId: number } | { code: string } | { doctorId: number } | null {
  let m = /^\/(?:c|display|api\/public\/clinic)\/([^/]+)/.exec(path);
  if (m) return { slug: m[1] };
  m = /^\/(?:clinic|api\/clinic)\/(\d+)/.exec(path);
  if (m) return { clinicId: Number(m[1]) };
  m = /^\/(?:t|api\/public\/token)\/([^/]+)/.exec(path);
  if (m) return { code: m[1] };
  m = /^\/api\/public\/doctor\/(\d+)/.exec(path);
  return m ? { doctorId: Number(m[1]) } : null;
}

/** Stays open for everybody, so that the super admin can log in and the daily reminders still run. */
export const alwaysOpen = (path: string) => /^\/(maintenance|privacy|admin|api\/admin|api\/auth|api\/me|api\/cron)(\/|$)|^\/api\/public\/clinic\/[^/]+\/logo$/.test(path);
