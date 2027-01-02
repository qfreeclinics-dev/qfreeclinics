// Made-up token pages to look at each state of /t/<code>, on the developer's machine only. No database, no messages.
import type { TokenView } from "./types.ts";

const plusDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/** /t/demo-ontime, /t/demo-late … null for any other code, and always in production. */
export function demoToken(code: string, today: string): TokenView | null {
  if (process.env.NODE_ENV === "production" || !code.startsWith("demo-")) return null;
  // times are set from the clock, so every page looks the same whenever it is opened
  const ist = new Date(Date.now() + 330 * 60000);
  const now = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const later = (min: number) => {
    const m = Math.min(23 * 60 + 55, Math.ceil((now + min) / 5) * 5);
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };
  const base: TokenView = {
    clinic: { slug: "demo-clinic", name: "Demo Clinic", phone: "9000000000", logoVersion: 0 },
    doctor: { id: 0, name: "Dr. Demo", speciality: "General" },
    number: 14, name: "Test Patient", day: today, slotTime: later(45), autoTime: false, waitlist: false, cancelReason: null,
    status: "waiting", isToday: true, ahead: 4, estWait: 35, etaTime: later(45), earlyMin: 0, delayMin: 0, avgActual: true,
    serving: 9, servingExtra: false, guest: false, canManage: false, avgMinutes: 9, behind: 8, postponesLeft: 2, shortBreak: null,
  };
  const states: Record<string, Partial<TokenView>> = {
    ontime: {},
    late: { delayMin: 20, etaTime: later(65) },
    notstarted: { delayMin: 30, etaTime: later(75), serving: null, notStarted: true },
    early: { earlyMin: 40, ahead: 0, estWait: 0, etaTime: later(5), serving: 13 },
    far: { slotTime: later(240), etaTime: later(240), ahead: 0, serving: 9 },
    noslot: { slotTime: null, etaTime: later(30) },
    break: { delayMin: 15, etaTime: later(60), shortBreak: { from: later(-10), until: later(10), minutes: 15, active: true, reason: null } },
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
