import { STATES } from "./places.ts";
// Input cleaning for everything the outside world sends us.

const MOBILE = /^[6-9]\d{9}$/;

/** A person's name: 2-40 characters, no < or > . Returns null when it is not acceptable. */
export function cleanName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > 40 || /[<>]/.test(s)) return null;
  return s;
}

/** A 10-digit Indian mobile. Accepts spaces, +91, 91 and a leading 0. Returns null when it is not valid. */
/** A landline: digits only, with the STD code (7 to 12 digits). Spaces, dashes and brackets are ignored. */
export function cleanLandline(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const d = v.replace(/[\s\-()]/g, "");
  return /^\d{7,12}$/.test(d) ? d : null;
}

export function cleanMobile(v: unknown): string | null {
  if (typeof v !== "string") return null;
  let d = v.replace(/[\s-]/g, "");
  if (d.startsWith("+91")) d = d.slice(3);
  else if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return MOBILE.test(d) ? d : null;
}

const text = (v: unknown, min: number, max: number): string | null => {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s.length >= min && s.length <= max && !/[<>]/.test(s) ? s : null;
};

type Spec = {
  req?: [string, number, number][]; // required text: field, min, max length
  opt?: [string, number][]; // optional text (empty = null)
  nums?: [string, number, number][]; // integers
  mobiles?: string[]; // optional mobile (empty = null)
  reqMobiles?: string[]; // mandatory mobile (must be valid when sent, and always for a new record)
  landlines?: string[]; // optional landline (empty = null)
  enums?: [string, string[]][];
  nullNums?: [string, number, number][]; // integers, empty = null
  bools?: string[];
};

export type Parse<T> = { value: Partial<T> } | { error: "INVALID_INPUT"; field: string };

const int = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;

/** For a new record every required field must be present. For an update (partial) only the fields sent are checked. */
function parseFields<T>(body: Record<string, unknown>, partial: boolean, spec: Spec): Parse<T> {
  const out: Record<string, unknown> = {};
  const bad = (field: string): Parse<T> => ({ error: "INVALID_INPUT", field });
  const has = (k: string) => body[k] !== undefined;
  for (const [k, min, max] of spec.req ?? []) {
    if (!partial || has(k)) {
      const s = text(body[k], min, max);
      if (!s) return bad(k);
      out[k] = s;
    }
  }
  for (const [k, max] of spec.opt ?? []) {
    if (!has(k)) continue;
    if (body[k] === "" || body[k] === null) out[k] = null;
    else {
      const s = text(body[k], 1, max);
      if (!s) return bad(k);
      out[k] = s;
    }
  }
  for (const k of spec.mobiles ?? []) {
    if (!has(k)) continue;
    if (body[k] === "" || body[k] === null) out[k] = null;
    else {
      const m = cleanMobile(body[k]);
      if (!m) return bad(k);
      out[k] = m;
    }
  }
  for (const k of spec.reqMobiles ?? []) {
    if (partial && !has(k)) continue;
    const m = cleanMobile(body[k]);
    if (!m) return bad(k);
    out[k] = m;
  }
  for (const k of spec.landlines ?? []) {
    if (!has(k)) continue;
    if (body[k] === "" || body[k] === null) out[k] = null;
    else {
      const l = cleanLandline(body[k]);
      if (!l) return bad(k);
      out[k] = l;
    }
  }
  for (const [k, min, max] of spec.nums ?? []) {
    if (!has(k)) continue;
    const n = int(body[k], min, max);
    if (n === null) return bad(k);
    out[k] = n;
  }
  for (const [k, min, max] of spec.nullNums ?? []) {
    if (!has(k)) continue;
    if (body[k] === null || body[k] === "") out[k] = null;
    else {
      const n = int(body[k], min, max);
      if (n === null) return bad(k);
      out[k] = n;
    }
  }
  for (const k of spec.bools ?? []) {
    if (!has(k)) continue;
    if (typeof body[k] !== "boolean") return bad(k);
    out[k] = body[k];
  }
  for (const [k, allowed] of spec.enums ?? []) {
    if (!has(k)) continue;
    if (typeof body[k] !== "string" || !allowed.includes(body[k] as string)) return bad(k);
    out[k] = body[k];
  }
  return { value: out as Partial<T> };
}

export interface ClinicInput {
  name: string;
  address: string | null;
  district: string | null;
  state: string | null;
  pincode: string | null;
  phone: string;
  phone2: string | null;
  landline: string | null;
  landline2: string | null;
  hours_text: string | null;
  patient_login: boolean;
  advance_days: number;
  max_doctors: number;
  max_nurses: number;
}

/** Clinic details. The owner may change everything except the two plan limits, which only the super admin sets. */
export const parseClinic = (body: Record<string, unknown>, partial: boolean): ReturnType<typeof parseFields<ClinicInput>> => {
  const r = parseFields<ClinicInput>(body, partial, {
    req: [["name", 3, 60]],
    opt: [["address", 120], ["district", 40], ["pincode", 6], ["hours_text", 80]],
    reqMobiles: ["phone"],
    mobiles: ["phone2"],
    landlines: ["landline", "landline2"],
    enums: [["state", [...STATES]]],
    bools: ["patient_login"],
    nums: [["max_doctors", 0, 100], ["max_nurses", 0, 100], ["advance_days", 0, 60]],
  });
  // an Indian PIN code: six digits, not starting with 0
  if ("value" in r && r.value.pincode && !/^[1-9]\d{5}$/.test(r.value.pincode)) return { error: "INVALID_INPUT", field: "pincode" };
  return r;
};

export interface DoctorInput {
  name: string;
  speciality: string | null;
  qualification: string | null;
  experience_years: number | null;
  fee: number | null;
  languages: string | null;
  about: string | null;
  mobile: string | null;
  consult_minutes: number;
  max_per_day: number;
  queue_state: "open" | "break" | "closed";
}

export const parseDoctor = (body: Record<string, unknown>, partial: boolean) =>
  parseFields<DoctorInput>(body, partial, {
    req: [["name", 2, 60]],
    opt: [["speciality", 120], ["qualification", 80], ["languages", 60], ["about", 300]],
    mobiles: ["mobile"],
    nullNums: [["experience_years", 0, 70], ["fee", 0, 100000]],
    nums: [["consult_minutes", 3, 120], ["max_per_day", 1, 500]],
    enums: [["queue_state", ["open", "break", "closed"]], ["gender", ["female", "male", "other"]]],
  });

/** URL-friendly clinic address like "sri-murugan-clinic-k3f9". The random tail keeps addresses unguessable and unique. */
export function makeSlug(name: string, rand: () => string): string {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "");
  return `${base || "clinic"}-${rand()}`;
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function randomString(len: number, alphabet = ALPHABET): string {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => alphabet[x % alphabet.length]).join("");
}

export const isSlug = (s: string) => /^[a-z0-9-]{4,50}$/.test(s);
export const isCode = (s: string) => /^[a-z2-9]{12}$/.test(s);
export const newTokenCode = () => randomString(12, "abcdefghjkmnpqrstuvwxyz23456789");

/** The short code in a clinic's link, e.g. https://site/c/k7m2xq. Random, so links cannot be guessed. */
export const newClinicCode = () => randomString(6);

/** What a mobile box keeps while typing or pasting: digits only, never more than 10. "+91" and a leading 0 are dropped. */
export function mobileInput(v: string): string {
  let d = v.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d.slice(0, 10);
}
