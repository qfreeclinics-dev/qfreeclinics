// Web push (works in the browser / installed PWA, no app store). Uses the `web-push` npm package.
// Keys: run `npx web-push generate-vapid-keys` once and put them in the environment (see .env.example).
// Without keys the app still works: patients see the same alerts inside the app and by SMS.

export const pushConfigured = (): boolean => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const vapidPublicKey = (): string | null => process.env.VAPID_PUBLIC_KEY ?? null;

export interface PushSub {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
  icon?: string; // the clinic's logo, in place of ours
  buzz?: boolean; // vibrate longer (see public/sw.js)
}

/** Returns "ok", "gone" (the phone unsubscribed: delete this subscription) or "error". */
export async function sendPush(sub: PushSub, payload: PushPayload): Promise<"ok" | "gone" | "error"> {
  if (!pushConfigured()) return "error";
  try {
    const mod = await import("web-push");
    const webpush = (mod as unknown as { default?: typeof mod }).default ?? mod; // works whether the package is loaded as CJS or ESM
    webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:admin@example.com", process.env.VAPID_PUBLIC_KEY as string, process.env.VAPID_PRIVATE_KEY as string);
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: "high" });
    return "ok";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("push failed", status, (e as Error).message);
    return "error";
  }
}

/** The clinic's logo as the notification's picture; ours when it has none. */
export const clinicIcon = (c: { slug: string; logo_version: number }) => (c.logo_version > 0 ? `/api/public/clinic/${c.slug}/icon?v=${c.logo_version}&s=192` : undefined);
