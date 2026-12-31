import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const dir = new URL("../messages/", import.meta.url);
const en = JSON.parse(readFileSync(new URL("en.json", dir), "utf8")) as Record<string, string>;
const srcRoot = new URL("../", import.meta.url).pathname;

function walk(d: string): string[] {
  return readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test("no empty texts", () => {
  for (const k of Object.keys(en)) assert.ok(en[k].trim(), k);
});

test("every t(\"key\") used in screens exists", () => {
  const files = walk(srcRoot).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"));
  const missing: string[] = [];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/\bt\("([A-Za-z0-9_]+)"/g)) {
      if (!m[1].endsWith("_") && !(m[1] in en)) missing.push(`${f}: ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("dynamic key families are complete", () => {
  const fams: Record<string, string[]> = {
    st_: ["pending", "active", "suspended"],
    st_r_: ["today", "month", "prev", "custom"],
    bm_: ["paid", "part", "unpaid", "nodue"],
    mode_: ["upi", "cash", "bank", "card", "cheque", "other"],
    bill_: ["standard", "per_token"],
    cs_: ["all", "active", "demo", "hold", "expired", "nosub", "notstarted", "pending", "deleted"],
    state_: ["open", "break", "closed"],
    stateHint_: ["open", "break", "closed"],
    tk_: ["waiting", "serving", "done", "skipped", "cancelled", "upcoming"],
    k_: ["weekly", "custom", "leave", "off"],
    ls_: ["pending", "approved", "rejected", "cancelled"],
    role_: ["owner", "staff", "doctor", "nurse"],
    push_: ["unsupported", "denied", "not_configured", "error"],
    f_: ["name", "doctor", "speciality", "address", "district", "state", "month", "billingRate", "discount", "amount_paid", "mode", "paid_on", "phone", "phone2", "landline", "landline2", "hours_text", "max_doctors", "max_nurses", "ownerMobile", "validTill", "hours", "consult_minutes", "max_per_day", "advance_days", "queue_state", "qualification", "experience_years", "fee", "languages", "about", "mobile"],
  };
  for (const [p, xs] of Object.entries(fams)) for (const x of xs) assert.ok(p + x in en, p + x);
});

test("every error code returned by the server has a text", () => {
  const files = walk(srcRoot).filter((f) => /\.ts$/.test(f) && !f.endsWith(".test.ts"));
  const codes = new Set<string>();
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/fail\("([A-Z_]+)"/g)) codes.add(m[1]);
  }
  for (const c of ["NOT_ACTIVE", "EXPIRED", "CLOSED", "ALREADY", "TOO_MANY", "FULL", "PAUSED", "BAD_STATE", "NETWORK", "SERVER", "SLOT_TAKEN", "SLOT_UNAVAILABLE", "DOCTOR_INACTIVE", "MOBILE_TAKEN", "INVALID_LOGO", "STAFF_INACTIVE", "LIMIT_REACHED", "HAS_APPOINTMENTS", "NOBODY_BEHIND"]) codes.add(c);
  const missing = [...codes].filter((c) => !("e_" + c in en));
  assert.deepEqual(missing, []);
});
