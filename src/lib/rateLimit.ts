// Very small in-memory limiter. It stops simple abuse on one server instance.
// On serverless hosting each instance has its own memory, so for real protection
// use a shared store (for example Upstash Redis) or your host's firewall rules.
const hits = new Map<string, number[]>();

export function allow(id: string, limit = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  const recent = (hits.get(id) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(id, recent);
    return false;
  }
  recent.push(now);
  hits.set(id, recent);
  if (hits.size > 5000) hits.clear();
  return true;
}
