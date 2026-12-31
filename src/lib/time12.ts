/** "14:05" → "2:05 PM". Anything that is not a 24-hour time is returned as it is. */
export function to12(time: string): string {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)(?::\d\d)?$/.exec(time);
  if (!m) return time;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}
