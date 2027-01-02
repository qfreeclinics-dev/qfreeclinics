"use client";
import { api } from "./client";

export type PushResult = "ok" | "unsupported" | "denied" | "not_configured" | "error";

const b64 = (s: string) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Asks permission, subscribes this browser and saves the subscription for the logged-in patient. */
export async function enablePush(): Promise<PushResult> {
  if (!pushSupported()) return "unsupported";
  const k = await api<{ key: string | null }>("/api/push/key");
  if (!k.ok || !k.data.key) return "not_configured";
  try {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return "denied";
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k.data.key) }));
    return (await save(sub)) ? "ok" : "error";
  } catch {
    return "error";
  }
}

/** Saves this phone's subscription under whoever is logged in now. */
async function save(sub: PushSubscription): Promise<boolean> {
  const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  return (await api("/api/push/subscribe", "POST", { endpoint: j.endpoint, keys: j.keys })).ok;
}

/**
 * true when this browser already allowed notifications and has a subscription. A phone is registered to one number, so it is
 * saved again here: after logging in with another number, the alerts must come for that number, without asking a second time.
 */
export async function pushActive(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) void save(sub).catch(() => {});
    return Boolean(sub);
  } catch {
    return false;
  }
}
