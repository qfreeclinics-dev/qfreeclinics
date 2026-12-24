// MSG91 OTP widget (OTP_MODE=msg91). MSG91 sends and checks the code in the browser and gives the browser an
// access token. The server must never trust the browser: it asks MSG91 about that token here.
//   MSG91_WIDGET_ID, MSG91_TOKEN_AUTH = from the widget snippet (they reach the browser)
//   MSG91_AUTH_KEY                    = account authkey, server only

export function msg91Widget(): { widgetId: string; tokenAuth: string } | null {
  const widgetId = process.env.MSG91_WIDGET_ID;
  const tokenAuth = process.env.MSG91_TOKEN_AUTH;
  return widgetId && tokenAuth && process.env.MSG91_AUTH_KEY ? { widgetId, tokenAuth } : null;
}

function jwtPayload(token: string): unknown {
  try {
    return JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());
  } catch {
    return null;
  }
}

const has = (v: unknown, wanted: string): boolean =>
  v !== null && typeof v === "object" ? Object.values(v).some((x) => has(x, wanted)) : String(v) === wanted;

/** True only if MSG91 accepts the token AND the token belongs to this mobile. */
export async function verifyAccessToken(mobile: string, token: string): Promise<boolean> {
  const authkey = process.env.MSG91_AUTH_KEY;
  if (!authkey || !token || token.length > 4000) return false;
  try {
    const res = await fetch("https://control.msg91.com/api/v5/widget/verifyAccessToken", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ authkey, "access-token": token }),
      signal: AbortSignal.timeout(10000),
    });
    const body = (await res.json().catch(() => null)) as { type?: string; message?: unknown } | null;
    // MSG91 can answer HTTP 200 for a refused token, so the body has to say success.
    if (!res.ok || body?.type !== "success") {
      console.error("MSG91 refused the token", res.status, String(body?.message ?? ""));
      return false;
    }
    // MSG91 does not document where the number is, so look in the answer and in the token it just accepted.
    const wanted = "91" + mobile;
    if (has(body, wanted) || has(jwtPayload(token), wanted)) return true;
    console.error("MSG91 accepted the token but the number was not found. Answer fields:", Object.keys(body).join(","), "token fields:", Object.keys((jwtPayload(token) as object) ?? {}).join(","));
    return false;
  } catch (e) {
    console.error("MSG91 verify failed", e);
    return false;
  }
}
