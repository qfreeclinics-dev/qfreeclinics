// Small per-clinic settings that have no database column of their own, kept as one JSON value per clinic.
import { cached, forget } from "./cache.ts";
import { readSetting, writeSetting } from "./db.ts";
import type { ExtraSlots } from "./extra.ts";
import { onlineStopped, pausedOn, type OnlineOff, type Pause } from "./pause.ts";

export interface ClinicExtras {
  /** Name under the icon when the clinic page is installed. Empty = clinic name. */
  appName?: string;
  /** Comma separated. */
  specialities?: string;
  /** Patients choose only the date: booking takes the next free time of it. Set by the super admin. */
  directBooking?: boolean;
  /** "Next visit" switched off by the super admin. Absent = on. */
  nextVisitOff?: boolean;
  /** Extra tokens by doctor id. */
  slots?: Record<string, ExtraSlots[]>;
  /** Today's tokens stopped for a while, by doctor id. */
  paused?: Record<string, Pause>;
  /** Online booking switched off by the owner. */
  onlineOff?: OnlineOff;
}

const key = (clinicId: number) => `clinic-${clinicId}`;
const read = async (clinicId: number) => JSON.parse((await readSetting(key(clinicId))) ?? "{}") as ClinicExtras;

export const clinicExtras = (clinicId: number): Promise<ClinicExtras> => cached(key(clinicId), 10_000, () => read(clinicId));

/** Reads the newest value first, so one change never wipes another. */
export async function changeExtras(clinicId: number, change: (x: ClinicExtras) => ClinicExtras): Promise<void> {
  await writeSetting(key(clinicId), JSON.stringify(change(await read(clinicId))));
  forget(key(clinicId));
}

export const doctorExtra = async (clinicId: number, doctorId: number): Promise<ExtraSlots[]> => (await clinicExtras(clinicId)).slots?.[doctorId] ?? [];

export const doctorPaused = async (clinicId: number, doctorId: number, day: string) => pausedOn((await clinicExtras(clinicId)).paused?.[doctorId], day);

export const doctorOnlineStopped = async (clinicId: number, doctorId: number) => onlineStopped((await clinicExtras(clinicId)).onlineOff, doctorId);

export const nextVisitOn = async (clinicId: number) => !(await clinicExtras(clinicId)).nextVisitOff;
