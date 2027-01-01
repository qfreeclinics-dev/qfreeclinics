// The clinic can stop giving today's tokens for a while: from patients' phones, at the desk, or both.
// A pause is for the day it was set; the next day starts open again.

export type PauseKind = "online" | "walkin";
export interface Pause {
  day: string;
  online?: boolean;
  walkin?: boolean;
}

/** Which kind of pause applies to a token taken this way. */
export const pauseKind = (source: "online" | "guest" | "nurse" | "walkin"): PauseKind => (source === "online" || source === "guest" ? "online" : "walkin");

export function pausedOn(p: Pause | undefined, day: string): { online: boolean; walkin: boolean } {
  const today = p?.day === day ? p : undefined;
  return { online: Boolean(today?.online), walkin: Boolean(today?.walkin) };
}

export const setPause = (p: Pause | undefined, day: string, kind: PauseKind, on: boolean): Pause => ({ day, ...pausedOn(p, day), [kind]: on });

/** Online booking switched off by the owner, for the whole clinic or some doctors. Stays until switched on again; every date. */
export interface OnlineOff {
  clinic?: boolean;
  doctors?: number[];
}

export const onlineStopped = (off: OnlineOff | undefined, doctorId: number): boolean => Boolean(off?.clinic || off?.doctors?.includes(doctorId));

/** `doctorId` null = the whole clinic. */
export function setOnline(off: OnlineOff | undefined, doctorId: number | null, on: boolean): OnlineOff {
  if (doctorId === null) return { ...off, clinic: !on };
  const rest = (off?.doctors ?? []).filter((id) => id !== doctorId);
  return { ...off, doctors: on ? rest : [...rest, doctorId] };
}
