import test from "node:test";
import assert from "node:assert/strict";
import { cleanMobile, cleanName, isCode, isSlug, makeSlug, newClinicCode, newTokenCode, parseClinic, parseDoctor, mobileInput } from "./validate.ts";

test("mobile numbers", () => {
  assert.equal(cleanMobile("98765 43210"), "9876543210");
  assert.equal(cleanMobile("+91 98765 43210"), "9876543210");
  assert.equal(cleanMobile("919876543210"), "9876543210");
  assert.equal(cleanMobile("09876543210"), "9876543210");
  assert.equal(cleanMobile("1234567890"), null);
  assert.equal(cleanMobile("98765"), null);
  assert.equal(cleanMobile(5), null);
});

test("names", () => {
  assert.equal(cleanName("  Ravi   Kumar "), "Ravi Kumar");
  assert.equal(cleanName("முருகன்"), "முருகன்");
  assert.equal(cleanName("R"), null);
  assert.equal(cleanName("<script>"), null);
  assert.equal(cleanName("x".repeat(41)), null);
});

test("a new clinic needs a name and mobile number 1; the other numbers are optional", () => {
  assert.ok("value" in parseClinic({ name: "Sri Murugan Clinic", phone: "98765 43210" }, false));
  assert.deepEqual(parseClinic({ name: "Sri Murugan Clinic" }, false), { error: "INVALID_INPUT", field: "phone" });
  const r = parseClinic({ name: "Sri Murugan Clinic", phone: "9876543210", phone2: "", landline: "0452 234 5678", landline2: "(044) 2345-6789" }, false);
  assert.deepEqual("value" in r && [r.value.phone2, r.value.landline, r.value.landline2], [null, "04522345678", "04423456789"]);
  assert.deepEqual(parseClinic({ name: "Sri Murugan Clinic", phone: "9876543210", landline: "12345" }, false), { error: "INVALID_INPUT", field: "landline" });
  assert.deepEqual(parseClinic({ name: "Sri Murugan Clinic", phone: "9876543210", phone2: "123" }, false), { error: "INVALID_INPUT", field: "phone2" });
  assert.deepEqual(parseClinic({ name: "x" }, false), { error: "INVALID_INPUT", field: "name" });
  assert.deepEqual(parseClinic({}, false), { error: "INVALID_INPUT", field: "name" });
});

test("clinic update checks only what is sent", () => {
  assert.deepEqual(parseClinic({ max_doctors: 3, max_nurses: 0 }, true), { value: { max_doctors: 3, max_nurses: 0 } });
  assert.deepEqual(parseClinic({ max_doctors: 101 }, true), { error: "INVALID_INPUT", field: "max_doctors" });
  assert.deepEqual(parseClinic({ max_nurses: -1 }, true), { error: "INVALID_INPUT", field: "max_nurses" });
  assert.deepEqual(parseClinic({ phone: "123" }, true), { error: "INVALID_INPUT", field: "phone" });
  assert.deepEqual(parseClinic({ phone: "", address: "" }, true), { error: "INVALID_INPUT", field: "phone" }); // mobile 1 can be changed, not removed
  assert.deepEqual(parseClinic({ phone2: "", address: "" }, true), { value: { phone2: null, address: null } });
  assert.deepEqual(parseClinic({ max_doctors: "5" }, true), { error: "INVALID_INPUT", field: "max_doctors" });
  assert.deepEqual(parseClinic({ patient_login: false }, true), { value: { patient_login: false } });
  assert.deepEqual(parseClinic({ patient_login: "no" }, true), { error: "INVALID_INPUT", field: "patient_login" });
  assert.deepEqual(parseClinic({ name: "<b>x</b>" }, true), { error: "INVALID_INPUT", field: "name" });
});

test("doctor fields", () => {
  assert.ok("value" in parseDoctor({ name: "Dr. Kumar", consult_minutes: 10, max_per_day: 40 }, false));
  assert.deepEqual(parseDoctor({ consult_minutes: 2 }, true), { error: "INVALID_INPUT", field: "consult_minutes" });
  assert.deepEqual(parseDoctor({ consult_minutes: 121 }, true), { error: "INVALID_INPUT", field: "consult_minutes" });
  assert.deepEqual(parseDoctor({ max_per_day: 0 }, true), { error: "INVALID_INPUT", field: "max_per_day" });
  assert.deepEqual(parseDoctor({ queue_state: "x" }, true), { error: "INVALID_INPUT", field: "queue_state" });
  assert.deepEqual(parseDoctor({ queue_state: "break", consult_minutes: 15 }, true), { value: { queue_state: "break", consult_minutes: 15 } });
  assert.deepEqual(parseDoctor({}, false), { error: "INVALID_INPUT", field: "name" });
});

test("doctor profile fields", () => {
  assert.deepEqual(parseDoctor({ qualification: "MBBS, MD", experience_years: 12, fee: 300, languages: "Tamil, English", mobile: "98765 43210" }, true), {
    value: { qualification: "MBBS, MD", experience_years: 12, fee: 300, languages: "Tamil, English", mobile: "9876543210" },
  });
  assert.deepEqual(parseDoctor({ fee: "", experience_years: null, mobile: "" }, true), { value: { fee: null, experience_years: null, mobile: null } });
  assert.deepEqual(parseDoctor({ fee: -1 }, true), { error: "INVALID_INPUT", field: "fee" });
  assert.deepEqual(parseDoctor({ experience_years: 71 }, true), { error: "INVALID_INPUT", field: "experience_years" });
  assert.deepEqual(parseDoctor({ mobile: "123" }, true), { error: "INVALID_INPUT", field: "mobile" });
  assert.deepEqual(parseDoctor({ about: "<script>" }, true), { error: "INVALID_INPUT", field: "about" });
});

test("slugs and codes", () => {
  assert.equal(makeSlug("Sri Murugan Clinic!", () => "k3f9"), "sri-murugan-clinic-k3f9");
  assert.equal(makeSlug("முருகன் கிளினிக்", () => "ab12"), "clinic-ab12");
  assert.ok(isSlug(makeSlug("A".repeat(80), () => "zzzz")));
  assert.ok(isSlug(newClinicCode()), "short clinic code");
  assert.equal(newClinicCode().length, 6);
  assert.ok(!isSlug("../etc"));
  const c = newTokenCode();
  assert.ok(isCode(c), c);
  assert.ok(!isCode("short"));
});

test("a mobile box never holds more than 10 digits", () => {
  assert.equal(mobileInput("98765432109999"), "9876543210");
  assert.equal(mobileInput("+91 98765 43210"), "9876543210");
  assert.equal(mobileInput("098765-43210"), "9876543210");
  assert.equal(mobileInput("9a8 7"), "987");
});
