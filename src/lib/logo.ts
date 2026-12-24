// The clinic logo is kept as a small data URL. Only png, jpeg and webp are accepted (never svg: it can carry scripts).
export const MAX_LOGO_BYTES = 150_000;
const RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

/** Returns the data URL when it is an acceptable small image, otherwise null. */
export function cleanLogo(v: unknown): string | null {
  if (typeof v !== "string" || v.length > MAX_LOGO_BYTES * 1.4) return null;
  const m = RE.exec(v);
  if (!m) return null;
  const bytes = decodeLogo(v);
  if (!bytes || bytes.bytes.length > MAX_LOGO_BYTES) return null;
  // The first bytes must really be that image type.
  const b = bytes.bytes;
  const ok =
    (m[1] === "image/png" && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) ||
    (m[1] === "image/jpeg" && b[0] === 0xff && b[1] === 0xd8) ||
    (m[1] === "image/webp" && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46);
  return ok ? v : null;
}

export function decodeLogo(v: string | null): { mime: string; bytes: Uint8Array } | null {
  if (!v) return null;
  const m = RE.exec(v);
  if (!m) return null;
  try {
    const bin = atob(m[2]);
    return { mime: m[1], bytes: Uint8Array.from(bin, (c) => c.charCodeAt(0)) };
  } catch {
    return null;
  }
}
