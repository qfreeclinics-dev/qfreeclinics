import test from "node:test";
import assert from "node:assert/strict";
import { buildClinicView, buildDoctorView, buildStaffView, buildTokenView, isAccepting } from "./views.ts";
import { pickAlerts } from "./queue.ts";
import type { ClinicRow, DoctorRow, TokenRow } from "./types.ts";

const DAY = "2026-01-05";
const clinic: ClinicRow = {
  id: 1, slug: "sri-clinic-ab12", name: "Sri Clinic", address: null, district: null, state: null, phone: "9876543210", phone2: null, landline: null, landline2: null, hours_text: null, owner_mobile: "9000000001",
  status: "active", max_doctors: 2, max_nurses: 1, valid_till: null, billing_type: "standard", billing_rate: 500, valid_from: null, plan: "paid", deleted_at: null, logo_version: 0, patient_login: true, advance_days: 14, created_at: "2026-01-01T00:00:00Z",
};
const doctor = (id: number, extra: Partial<DoctorRow> = {}): DoctorRow => ({
  id, clinic_id: 1, name: "Dr " + id, speciality: null, qualification: null, experience_years: null, fee: null, languages: null, about: null, mobile: null, consult_minutes: 10, max_per_day: 3, advance_days: 14, queue_state: "open", photo_version: 0, break_from: null, break_until: null, break_reason: null, active: true, deleted_at: null, created_at: "2026-01-01T00:00:00Z", ...extra,
});
const tok = (id: number, status: TokenRow["status"], extra: Partial<TokenRow> = {}): TokenRow => ({
  id, clinic_id: 1, doctor_id: 1, day: DAY, number: id, slot_at: null, code: "c".repeat(12), name: "Secret Name " + id, mobile: "90000000" + String(id).padStart(2, "0"),
  status, source: "online", postponed: 0, queue_ts: new Date(Date.parse("2026-01-05T04:00:00Z") + id * 60000).toISOString(), created_at: "2026-01-05T03:00:00Z",
  called_at: null, finished_at: null, issued_sent_at: null, n5_sent_at: null, n3_sent_at: null, n1_sent_at: null, called_sent_at: null, ...extra,
});

test("clinic view shows numbers only, never names or mobiles, and hides inactive doctors", () => {
  const tokens = [tok(1, "serving"), tok(2, "waiting"), tok(3, "waiting")];
  const v = buildClinicView(clinic, [doctor(1), doctor(2, { active: false })], { 1: tokens }, DAY);
  assert.equal(v.doctors.length, 1);
  assert.equal(v.doctors[0].serving, 1);
  assert.equal(v.doctors[0].waiting, 2);
  assert.deepEqual(v.doctors[0].next, [2, 3]);
  const s = JSON.stringify(v);
  assert.equal(v.doctors[0].hours, "");
  assert.ok(!s.includes("Secret Name") && !s.includes("90000000"));
});

test("doctor is full when issued reaches max_per_day; cancelled tokens do not count", () => {
  assert.equal(buildDoctorView(clinic, doctor(1), [tok(1, "waiting"), tok(2, "waiting"), tok(3, "cancelled")], DAY).full, false);
  assert.equal(buildDoctorView(clinic, doctor(1), [tok(1, "waiting"), tok(2, "waiting"), tok(3, "waiting")], DAY).full, true);
});

test("accepting depends on clinic status, plan end and doctor active", () => {
  assert.equal(isAccepting(clinic, DAY), true);
  assert.equal(isAccepting({ ...clinic, status: "suspended" }, DAY), false);
  assert.equal(isAccepting({ ...clinic, valid_till: "2026-01-04" }, DAY), false);
  assert.equal(isAccepting({ ...clinic, valid_till: DAY }, DAY), true);
  assert.equal(buildDoctorView(clinic, doctor(1, { active: false }), [], DAY).accepting, false);
});

test("token view: position and wait, only for today", () => {
  const tokens = [tok(1, "serving"), tok(2, "waiting"), tok(3, "waiting")];
  const v = buildTokenView(clinic, doctor(1), tokens, tokens[2], DAY);
  assert.equal(v.ahead, 1);
  assert.equal(v.serving, 1);
  assert.equal(v.estWait, 15); // (1 + 0.5) * 10 = 15
  assert.equal(v.isToday, true);
  assert.equal(v.avgMinutes, 10);
  assert.equal(v.behind, 0);
  assert.equal(v.postponesLeft, 2);
  assert.equal(v.canManage, false);
  assert.equal(buildTokenView(clinic, doctor(1), tokens, tokens[1], DAY).behind, 1);
  assert.equal(buildTokenView(clinic, doctor(1), tokens, tokens[1], DAY, "9000000002").canManage, true);
  assert.equal(buildTokenView(clinic, doctor(1), tokens, tokens[1], DAY, "9111111111").canManage, false);
  const g = { ...tokens[1], source: "guest" as const };
  assert.equal(buildTokenView(clinic, doctor(1), tokens, g, DAY, "9000000002").canManage, true); // logged in with that number
  assert.equal(buildTokenView(clinic, doctor(1), tokens, g, DAY).canManage, false);
  assert.equal(buildTokenView(clinic, doctor(1), tokens, g, DAY).guest, true);
  const later = buildTokenView(clinic, doctor(1), tokens, tok(9, "waiting", { day: "2026-01-09", slot_at: "2026-01-09T04:30:00Z" }), DAY);
  assert.equal(later.isToday, false);
  assert.equal(later.ahead, null);
  assert.equal(later.slotTime, "10:00");
  assert.equal(later.serving, null);
});

test("staff view lists the line in slot order with minutes", () => {
  const now = Date.parse("2026-01-05T04:30:00Z");
  const tokens = [
    tok(1, "serving", { called_at: "2026-01-05T04:25:00Z" }),
    tok(2, "waiting", { slot_at: "2026-01-05T05:00:00Z", queue_ts: "2026-01-05T05:00:00Z" }),
    tok(3, "waiting", { slot_at: "2026-01-05T04:40:00Z", queue_ts: "2026-01-05T04:40:00Z" }),
    tok(4, "skipped"),
    tok(5, "done"),
  ];
  const v = buildStaffView(clinic, [doctor(1)], doctor(1), tokens, "owner", "https://x/c/y", DAY, now);
  assert.equal(v.serving?.servingMinutes, 5);
  assert.deepEqual(v.waiting.map((w) => w.number), [3, 2]);
  assert.equal(v.waiting[0].slotTime, "10:10");
  assert.deepEqual(v.skipped.map((w) => w.number), [4]);
  assert.equal(v.done, 1);
  assert.equal(v.issued, 5);
  assert.equal(v.clinic.link, "https://x/c/y");
});

test("doctor card carries profile details and the weekly timetable", () => {
  const d = doctor(1, { qualification: "MBBS", experience_years: 8, fee: 250, languages: "Tamil" });
  const hours = [{ doctor_id: 1, weekday: 1, start_time: "09:00:00", end_time: "12:00:00" }, { doctor_id: 2, weekday: 1, start_time: "10:00:00", end_time: "11:00:00" }];
  const v = buildClinicView(clinic, [d], {}, DAY, hours);
  assert.equal(v.doctors[0].hours, "Mon 9:00 AM–12:00 PM");
  assert.equal(v.doctors[0].fee, 250);
  assert.equal(v.doctors[0].qualification, "MBBS");
});

test("a doctor's short break shows on the views and is counted in the wait", () => {
  const now = Date.parse("2026-01-05T10:00:00+05:30"); // DAY in Indian time
  const brk = { break_from: new Date(now - 5 * 60000).toISOString(), break_until: new Date(now + 20 * 60000).toISOString(), break_reason: "Emergency" };
  const tokens = [tok(1, "waiting"), tok(2, "waiting")];
  const plain = buildTokenView(clinic, doctor(1), tokens, tokens[1], DAY, null, now);
  const withBreak = buildTokenView(clinic, doctor(1, brk), tokens, tokens[1], DAY, null, now);
  assert.equal(plain.shortBreak, null);
  assert.deepEqual(withBreak.shortBreak, { from: "09:55", until: "10:20", minutes: 20, active: true, reason: "Emergency" });
  assert.equal(withBreak.estWait, 30); // 1 ahead x 10 min, plus the 20 minute break
  assert.equal(plain.estWait, 10);
});

test("token view shows about when the patient will be seen and how late against the booked slot", () => {
  // Doctor takes 10 minutes (setting). One patient is being served and 2 wait before this booked token.
  const slot = "2026-01-09T04:30:00Z"; // 10:00 IST
  const tokens = [tok(1, "serving"), tok(2, "waiting"), tok(3, "waiting"), tok(4, "waiting", { slot_at: slot })];
  const now = new Date("2026-01-09T04:30:00Z").getTime();
  const v = buildTokenView(clinic, doctor(1), tokens, tokens[3], DAY, null, now);
  // ahead 2 + half of the serving one = 2.5 x 10 = 25 min
  assert.equal(v.estWait, 25);
  assert.equal(v.etaTime, "10:25");
  assert.equal(v.delayMin, 25);
  assert.equal(v.avgActual, false);
});

test("a booked slot is expected on time, unless the doctor has started and is running early", () => {
  const now = Date.parse("2026-01-08T05:00:00Z"); // 10:30
  const mine = tok(50, "waiting", { slot_at: "2026-01-08T06:10:00Z", queue_ts: "2026-01-08T06:10:00Z" }); // 11:40
  const notStarted = buildTokenView(clinic, doctor(1), [mine], mine, DAY, null, now);
  assert.equal(notStarted.etaTime, "11:40");
  assert.equal(notStarted.earlyMin, 0);
  const serving = tok(49, "serving", { called_at: "2026-01-08T04:55:00Z", queue_ts: "2026-01-08T04:50:00Z" });
  const early = buildTokenView(clinic, doctor(1), [serving, mine], mine, DAY, null, now);
  assert.ok(early.earlyMin > 0 && early.etaTime! < "11:40");
});

test("a morning that finished early does not call an evening patient in the lunch break", () => {
  const at = (hm: string) => new Date(`2027-01-04T${hm}:00+05:30`).toISOString();
  const done = { id: 1, number: 1, status: "done" as const, queue_ts: at("09:00"), called_at: at("10:00"), finished_at: at("10:10"), slot_at: at("10:00") };
  const me = { id: 9, number: 20, name: "A", day: "2027-01-04", status: "waiting" as const, queue_ts: at("18:00"), slot_at: at("18:00"), auto_time: true, mobile: "9000000002", source: "online", called_at: null, finished_at: null };
  const view = (hm: string) => buildTokenView({} as never, { consult_minutes: 10 } as never, [done, me], me as never, "2027-01-04", null, new Date(at(hm)).getTime());
  assert.deepEqual([view("14:00").etaTime, view("14:00").earlyMin], ["18:00", 0]);
  assert.equal(pickAlerts([done, me], new Date(at("14:00")).getTime()).near.length, 0);
  // near their time, but the evening session has not begun: still the booked time
  assert.deepEqual([view("17:00").etaTime, pickAlerts([done, me], new Date(at("17:00")).getTime()).near.length], ["18:00", 0]);
  // the doctor is seeing somebody again: now an early turn is told
  const inside = { ...done, id: 2, number: 2, status: "serving" as const, called_at: at("16:55"), finished_at: null };
  const now = new Date(at("17:00")).getTime();
  assert.ok(buildTokenView({} as never, { consult_minutes: 10 } as never, [done, inside, me] as never, me as never, "2027-01-04", null, now).earlyMin > 0);
  assert.equal(pickAlerts([done, inside, me], now).near.length, 1);
});
