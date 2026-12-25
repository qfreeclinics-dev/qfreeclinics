// Login session = a signed cookie (HMAC-SHA256) holding the mobile number and an expiry,
// and the clinic whose page the person logged in from: that login shows only that clinic's data.
// Nothing is stored on the server, so it works without a database. To log everyone out, change SESSION_SECRET.

export const SESSION_COOKIE = "ct_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET (32+ characters) is not set");
  return "dev-only-secret-dev-only-secret-dev-only";
}

const toB64u = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const key = (usage: "sign" | "verify") =>
  crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, [usage]);

export async function createSession(mobile: string, name: string | null = null, nowMs: number = Date.now(), clinicId: number | null = null): Promise<string> {
  const body = toB64u(enc.encode(JSON.stringify({ m: mobile, n: name ?? undefined, c: clinicId ?? undefined, e: nowMs + SESSION_DAYS * 86400000 })));
  const sig = await crypto.subtle.sign("HMAC", await key("sign"), enc.encode(body));
  return `${body}.${toB64u(sig)}`;
}

export async function readSession(token: string | null | undefined, nowMs: number = Date.now()): Promise<{ mobile: string; name: string | null; clinicId?: number } | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await key("verify"), fromB64u(sig), enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64u(body))) as { m?: string; n?: string; c?: number; e?: number };
    if (!p.m || !/^[6-9]\d{9}$/.test(p.m) || !p.e || p.e < nowMs) return null;
    return { mobile: p.m, name: typeof p.n === "string" && p.n ? p.n : null, ...(Number.isInteger(p.c) ? { clinicId: p.c } : {}) };
  } catch {
    return null;
  }
}

export function cookieFrom(req: Request, name: string): string | null {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export const getSession = (req: Request) => readSession(cookieFrom(req, SESSION_COOKIE));

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});
