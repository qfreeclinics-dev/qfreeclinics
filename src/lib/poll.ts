import type { TokenView } from "./types.ts";

/**
 * How often a patient's token page asks the server for news, in milliseconds.
 * Far from the front of the line nothing important changes, so the phone asks rarely (this is what keeps the server
 * calm when thousands of patients wait at the same time). Close to the front it asks often.
 */
export function pollMs(v: Pick<TokenView, "status" | "isToday" | "ahead"> | null): number {
  if (!v) return 8000;
  if (v.status === "done" || v.status === "cancelled") return 60000;
  if (!v.isToday) return 60000;
  if (v.ahead === null) return 8000;
  if (v.ahead >= 20) return 30000;
  if (v.ahead >= 8) return 15000;
  if (v.ahead >= 3) return 8000;
  return 5000;
}
