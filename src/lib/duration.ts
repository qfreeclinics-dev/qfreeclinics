/** "45 min", "1 hr 20 min", "2 days 3 hr". */
export function duration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ""}`;
  const days = Math.floor(m / 1440);
  const hr = Math.floor((m % 1440) / 60);
  return `${days} day${days > 1 ? "s" : ""}${hr ? ` ${hr} hr` : ""}`;
}
