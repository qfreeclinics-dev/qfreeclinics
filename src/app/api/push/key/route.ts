import { json } from "@/lib/http";
import { pushConfigured, vapidPublicKey } from "@/lib/push";

/** The public key the browser needs to subscribe. null when push is not set up on this server. */
export async function GET() {
  return json({ key: pushConfigured() ? vapidPublicKey() : null });
}
