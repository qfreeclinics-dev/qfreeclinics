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
