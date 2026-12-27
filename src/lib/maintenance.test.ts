import assert from "node:assert/strict";
import { test } from "node:test";
import { alwaysOpen, cleanMaintenance, pathTarget, underMaintenance } from "./maintenance.ts";

test("maintenance ends by itself after the given time", () => {
  const m = cleanMaintenance({ on: true, until: "2026-12-27T18:00:00+05:30" });
  assert.equal(underMaintenance(m, Date.parse("2026-12-27T17:59:00+05:30")), true);
  assert.equal(underMaintenance(m, Date.parse("2026-12-27T18:00:00+05:30")), false);
  assert.equal(underMaintenance(cleanMaintenance({ on: true }), Date.now()), true);
  assert.equal(underMaintenance(cleanMaintenance(null)), false);
});

test("testing clinics are read from a comma separated list", () => {
  assert.deepEqual(cleanMaintenance({ testers: " DJFP7K, ejfdmz,, djfp7k" }).testers, ["djfp7k", "ejfdmz"]);
});

test("paths are matched to their clinic, and the admin stays open", () => {
  assert.deepEqual(pathTarget("/c/djfp7k/login"), { slug: "djfp7k" });
  assert.deepEqual(pathTarget("/api/clinic/5/queue"), { clinicId: 5 });
  assert.deepEqual(pathTarget("/t/abc123"), { code: "abc123" });
  assert.deepEqual(pathTarget("/api/public/doctor/7/slots"), { doctorId: 7 });
  assert.equal(pathTarget("/my"), null);
  assert.equal(alwaysOpen("/admin/clinic/3"), true);
  assert.equal(alwaysOpen("/api/auth/verify"), true);
  assert.equal(alwaysOpen("/api/public/clinic/djfp7k/logo"), true);
  assert.equal(alwaysOpen("/login"), false);
  assert.equal(alwaysOpen("/owner"), false);
  assert.equal(alwaysOpen("/c/djfp7k"), false);
  assert.equal(alwaysOpen("/clinic/3"), false);
});
