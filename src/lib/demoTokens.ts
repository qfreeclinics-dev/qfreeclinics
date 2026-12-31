// Made-up token pages to look at each state of /t/<code>, on the developer's machine only. No database, no messages.
import type { TokenView } from "./types.ts";

const plusDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/** /t/demo-ontime, /t/demo-late … null for any other code, and always in production. */
export function demoToken(code: string, today: string): TokenView | null {
  if (process.env.NODE_ENV === "production" || !code.startsWith("demo-")) return null;
  const base: TokenView = {
    clinic: { slug: "demo-clinic", name: "Demo Clinic", phone: "9000000000", logoVersion: 0 },
    doctor: { id: 0, name: "Dr. Demo", speciality: "General" },
    number: 14, name: "Test Patient", day: today, slotTime: "20:30", autoTime: false, waitlist: false, cancelReason: null,
    status: "waiting", isToday: true, ahead: 4, estWait: 35, etaTime: "20:30", earlyMin: 0, delayMin: 0, avgActual: true,
    serving: 9, servingExtra: false, guest: false, canManage: false, avgMinutes: 9, behind: 8, postponesLeft: 2, shortBreak: null,
  };
  const states: Record<string, Partial<TokenView>> = {
    ontime: {},
    late: { delayMin: 20, etaTime: "20:50" },
    early: { earlyMin: 150, ahead: 0, estWait: 0, etaTime: "18:00" },
    noslot: { autoTime: true, earlyMin: 150, ahead: 0, estWait: 0, etaTime: "18:00" },
    break: { delayMin: 15, etaTime: "20:45", shortBreak: { from: "19:00", until: "19:20", minutes: 15, active: true, reason: null } },
    waiting: { waitlist: true, number: 10002, slotTime: null, etaTime: null },
    turn: { status: "serving", ahead: null },
    skipped: { status: "skipped", ahead: null },
    done: { status: "done", ahead: null },
    cancelled: { status: "cancelled", ahead: null, cancelReason: "Doctor had an emergency" },
    future: { day: plusDays(today, 2), isToday: false, ahead: null },
  };
  const state = states[code.slice(5)];
  return state ? { ...base, ...state } : null;
}
