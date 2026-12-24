// A database without the clinics.pincode column (see supabase/schema.sql) keeps the PIN code at the end of the address,
// "12 Main Road - 636001". These two functions put it there and take it out, so the screens always see two fields.
const TAIL = /^(?:(.*?)\s*-\s*)?([1-9]\d{5})$/;

export function joinPincode(address: string | null, pincode: string | null): string | null {
  return [address, pincode].filter(Boolean).join(" - ") || null;
}

export function splitPincode<T extends { address: string | null; pincode?: string | null }>(c: T): T {
  if (c.pincode) return c;
  const m = c.address ? TAIL.exec(c.address) : null;
  return m ? { ...c, address: m[1] || null, pincode: m[2] } : c;
}
