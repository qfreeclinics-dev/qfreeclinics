// A very short memory cache for data that many screens ask for at the same moment (the public clinic page).
// Each server instance keeps its own copy.

const kept = new Map<string, { until: number; value: Promise<unknown> }>();

/** Drops a kept answer, after the data behind it was changed. */
export const forget = (key: string) => void kept.delete(key);

/** Runs `load` at most once per `ms` for a key. Callers who arrive while it runs share the same answer. */
export function cached<T>(key: string, ms: number, load: () => Promise<T>, now: number = Date.now()): Promise<T> {
  const hit = kept.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T>;
  if (kept.size >= 500) for (const [k, v] of kept) if (v.until <= now || kept.size >= 500) kept.delete(k);
  const value = load();
  kept.set(key, { until: now + ms, value });
  // A failure is not kept: the next caller tries again.
  value.catch(() => {
    if (kept.get(key)?.value === value) kept.delete(key);
  });
  return value;
}
