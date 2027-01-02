import { nextWaitNumber, tokenNo, wantedNumber } from "./numbering.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { delayMinutes, hasActualAverage, aheadOf, avgServiceMinutes, estimateWaitMinutes, levelFor, uncoveredDoctors, pickAlerts, summarize, waitingOrder, type QTok, isExtra, countsToLimit } from "./queue.ts";

const T0 = Date.parse("2026-01-05T10:00:00Z");
const ts = (min: number) => new Date(T0 + min * 60000).toISOString();
const tok = (id: number, status: QTok["status"], extra: Partial<QTok> = {}): QTok => ({
  id, number: id, status, queue_ts: ts(id), called_at: null, finished_at: null, ...extra,
});

test("waiting patients are called in the order they joined", () => {
  const list = [tok(3, "waiting"), tok(1, "done"), tok(2, "waiting"), tok(4, "serving")];
  assert.deepEqual(waitingOrder(list).map((t) => t.id), [2, 3]);
  assert.equal(aheadOf(list, 2), 0);
  assert.equal(aheadOf(list, 3), 1);
  assert.equal(aheadOf(list, 1), null);
  assert.equal(aheadOf(list, 4), null);
});

test("a re-queued patient goes to the back of the line", () => {
  const list = [tok(1, "waiting", { queue_ts: ts(50) }), tok(2, "waiting"), tok(3, "waiting")];
  assert.deepEqual(waitingOrder(list).map((t) => t.id), [2, 3, 1]);
});

test("same time: lower id first", () => {
  const list = [tok(2, "waiting", { queue_ts: ts(1) }), tok(1, "waiting", { queue_ts: ts(1) })];
  assert.deepEqual(waitingOrder(list).map((t) => t.id), [1, 2]);
});

test("average service time uses the last visits and ignores accidental taps", () => {
  const visit = (id: number, mins: number) => tok(id, "done", { called_at: ts(0), finished_at: ts(mins) });
  assert.equal(avgServiceMinutes([visit(1, 6), visit(2, 8)], 9), 9); // fewer than 3 visits: use the setting
  assert.equal(avgServiceMinutes([visit(1, 6), visit(2, 8), visit(3, 10)], 9), 8);
  assert.equal(avgServiceMinutes([visit(1, 6), visit(2, 8), visit(3, 10), visit(4, 0.1)], 9), 8); // 6 seconds ignored
  assert.equal(avgServiceMinutes([visit(1, 90), visit(2, 90), visit(3, 90)], 9), 9); // 90 minutes: not a normal visit
});

test("wait estimate", () => {
  assert.equal(estimateWaitMinutes(0, 8, false), 0);
  assert.equal(estimateWaitMinutes(0, 8, true), 5);
  assert.equal(estimateWaitMinutes(3, 8, true), 30);
  assert.equal(estimateWaitMinutes(1, 10, false), 10);
  assert.equal(estimateWaitMinutes(1, 10, false, 20), 30);
  assert.equal(estimateWaitMinutes(0, 8, false, 12), 15); // next in line, but the doctor is on a break
  assert.equal(estimateWaitMinutes(0, 8, false, 0), 0);
});

test("summary counts", () => {
  const s = summarize([tok(1, "done"), tok(2, "serving"), tok(3, "waiting"), tok(4, "skipped"), tok(5, "cancelled")]);
  assert.deepEqual(s, { serving: 2, waiting: 1, done: 1, skipped: 1, cancelled: 1, issued: 4, lastNumber: 5 });
});

test("alerts at 5, 3 and 1 patient ahead, each once", () => {
  const mk = (id: number, extra: Partial<QTok> = {}) => tok(id, "waiting", { mobile: "9" + String(id).padStart(9, "0"), ...extra });
  const list: QTok[] = [tok(1, "serving", { mobile: "9000000001" }), ...[2, 3, 4, 5, 6, 7, 8].map((i) => mk(i))];
  // waiting order 2..8 -> ahead 0..6. Levels: ahead<=5 gets level 5 (ahead 4,5), ahead 2,3 -> level 3, ahead 0,1 -> level 1
  let a = pickAlerts(list);
  assert.deepEqual(a.called.map((t) => t.id), [1]);
  const lv = Object.fromEntries(a.near.map((n) => [n.token.id, n.level]));
  assert.deepEqual(lv, { 2: 1, 3: 1, 4: 3, 5: 3, 6: 5, 7: 5 });
  // a jump straight to level 1 claims 5 and 3 as well
  assert.deepEqual(a.near.find((n) => n.token.id === 2)?.claim, [5, 3, 1]);
  assert.deepEqual(a.near.find((n) => n.token.id === 6)?.claim, [5]);
  // after they were sent nothing repeats
  list[0].called_sent_at = "x";
  for (const t of list) { t.n5_sent_at = "x"; if (t.id <= 5) t.n3_sent_at = "x"; if (t.id <= 3) t.n1_sent_at = "x"; }
  a = pickAlerts(list);
  assert.deepEqual(a.called, []);
  assert.deepEqual(a.near, []);
});

test("a patient with level 5 sent gets level 3 later, only the new level is claimed", () => {
  const list: QTok[] = [tok(1, "waiting", { mobile: "9000000001", n5_sent_at: "x" }), tok(2, "waiting", { mobile: "9000000002" })];
  const a = pickAlerts(list);
  assert.deepEqual(a.near.map((n) => [n.token.id, n.level, n.claim]), [[2, 1, [5, 3, 1]], [1, 1, [3, 1]]].sort((x, y) => (x[0] as number) - (y[0] as number)));
});

test("patients without a mobile get no alert, and far patients get none", () => {
  const list: QTok[] = [tok(1, "waiting"), ...[2, 3, 4, 5, 6, 7].map((i) => tok(i, "waiting", { mobile: "9000000009" })), tok(8, "waiting", { mobile: "9000000008" })];
  const a = pickAlerts(list);
  assert.ok(!a.near.some((n) => n.token.id === 1));
  assert.ok(!a.near.some((n) => n.token.id === 8)); // ahead 7
});

test("levelFor gives the smallest alert level reached", () => {
  assert.equal(levelFor(null), null);
  assert.equal(levelFor(9), null);
  assert.equal(levelFor(6), null);
  assert.equal(levelFor(5), 5);
  assert.equal(levelFor(4), 5);
  assert.equal(levelFor(3), 3);
  assert.equal(levelFor(2), 3);
  assert.equal(levelFor(1), 1);
  assert.equal(levelFor(0), 1);
});

test("uncoveredDoctors: all-doctors nurse covers everybody, assigned nurse only hers", () => {
  const docs = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.deepEqual(uncoveredDoctors(docs, []), docs);
  assert.deepEqual(uncoveredDoctors(docs, [{ active: true, doctor_ids: null }]), []);
  assert.deepEqual(uncoveredDoctors(docs, [{ active: true, doctor_ids: [1, 3] }]), [{ id: 2 }]);
  assert.deepEqual(uncoveredDoctors(docs, [{ active: false, doctor_ids: null }, { active: true, doctor_ids: [2] }]), [{ id: 1 }, { id: 3 }]);
});

test("delay against the booked slot: only 5 minutes or more counts", () => {
  const slot = "2026-01-09T04:30:00Z"; // 10:00 IST
  const at = (hhmmUtc: string) => new Date(`2026-01-09T${hhmmUtc}:00Z`).getTime();
  assert.equal(delayMinutes(slot, at("04:30"), 0), 0);
  assert.equal(delayMinutes(slot, at("04:30"), 3), 0);
  assert.equal(delayMinutes(slot, at("04:30"), 15), 15);
  assert.equal(delayMinutes(slot, at("04:40"), 10), 20);
  assert.equal(delayMinutes(slot, at("04:00"), 10), 0); // early
  assert.equal(delayMinutes(null, at("04:40"), 30), 0); // walk-in has no booked time
});

test("real average needs 3 finished visits", () => {
  const mk = (id: number, mins: number): QTok => ({ id, number: id, status: "done", queue_ts: "2026-01-09T04:00:00Z", called_at: "2026-01-09T04:00:00Z", finished_at: new Date(Date.UTC(2026, 0, 9, 4, mins)).toISOString() });
  assert.equal(hasActualAverage([mk(1, 12), mk(2, 14)]), false);
  assert.equal(hasActualAverage([mk(1, 12), mk(2, 14), mk(3, 13)]), true);
  assert.equal(avgServiceMinutes([mk(1, 12), mk(2, 14), mk(3, 13)], 8), 13);
});

test("a desk patient without a time is extra only on a day of booked times", () => {
  const t = (source: string, slot_at: string | null) => ({ id: 1, number: 1, status: "waiting" as const, queue_ts: "2026-01-09T04:00:00Z", called_at: null, finished_at: null, source, slot_at });
  const booked = t("online", "2026-01-09T04:00:00Z");
  assert.equal(isExtra(t("walkin", null), [booked]), true);
  assert.equal(isExtra(t("walkin", "2026-01-09T04:10:00Z"), [booked]), false);
  assert.equal(isExtra(t("online", null), [booked]), false);
  assert.equal(isExtra(t("walkin", null), [t("walkin", null)]), false);
});

test("the line is called before the waiting list, even if the extra patient came earlier", () => {
  const t = (id: number, source: string, slot_at: string | null, queue_ts: string) => ({ id, number: id, status: "waiting" as const, queue_ts, called_at: null, finished_at: null, source, slot_at });
  const extra = t(43, "walkin", null, "2026-01-09T01:00:00Z");
  const booked = t(1, "walkin", "2026-01-09T03:30:00Z", "2026-01-09T03:30:00Z");
  assert.deepEqual(waitingOrder([extra, booked]).map((x) => x.id), [1, 43]);
});

test("a marked patient is on the waiting list even when nobody has a booked time", () => {
  const t = { id: 1, number: 1, status: "waiting" as const, queue_ts: "2026-01-09T01:00:00Z", called_at: null, finished_at: null, source: "walkin", slot_at: null, waitlist: true };
  assert.equal(isExtra(t, [t]), true);
});

test("the waiting list does not use up the day's tokens", () => {
  const t = (status: "waiting" | "cancelled", waitlist: boolean) => ({ id: 1, number: 1, status, queue_ts: "2026-01-09T01:00:00Z", called_at: null, finished_at: null, waitlist });
  assert.deepEqual([t("waiting", false), t("waiting", true), t("cancelled", false)].map(countsToLimit), [true, false, false]);
});

test("a picked time gets 'before you' alerts only when it is near and the doctor is seeing patients", () => {
  const tok = { id: 2, number: 2, status: "waiting" as const, source: "online" as const, mobile: "9000000001", queue_ts: "2026-01-05T20:30:00+05:30", slot_at: "2026-01-05T20:30:00+05:30", auto_time: false, called_at: null, finished_at: null };
  const inside = { ...tok, id: 1, number: 1, status: "serving" as const, mobile: null, slot_at: null, queue_ts: "2026-01-05T10:00:00+05:30" };
  const at = (hm: string) => Date.parse(`2026-01-05T${hm}:00+05:30`);
  assert.equal(pickAlerts([inside, tok], at("10:00")).near.length, 0); // still far away
  assert.equal(pickAlerts([tok], at("20:00")).near.length, 0); // nobody is being seen
  assert.equal(pickAlerts([inside, tok], at("20:00")).near.length, 1);
});

test("the average is of this session: a rest starts a new one", () => {
  const at = (hm: string) => `2026-01-05T${hm}:00+05:30`;
  const seen = (id: number, from: string, to: string) => ({ id, number: id, status: "done" as const, queue_ts: at(from), called_at: at(from), finished_at: at(to) });
  const morning = [seen(1, "10:00", "10:20"), seen(2, "10:20", "10:40"), seen(3, "10:40", "11:00")];
  assert.equal(avgServiceMinutes(morning, 9), 20);
  const evening = [seen(4, "17:00", "17:05"), seen(5, "17:05", "17:10")];
  assert.equal(avgServiceMinutes([...morning, ...evening], 9), 9); // only 2 so far this evening
  assert.equal(avgServiceMinutes([...morning, ...evening, seen(6, "17:10", "17:15")], 9), 5);
  const inside = { ...seen(7, "17:00", "17:00"), status: "serving" as const, finished_at: null };
  assert.equal(avgServiceMinutes([...morning, inside], 9), 9); // the first of the evening is inside
});

test("the waiting list counts from W1 and does not move the line's numbers", () => {
  assert.equal(nextWaitNumber([{ number: 25 }]), 10001);
  assert.equal(nextWaitNumber([{ number: 25 }, { number: 10001 }]), 10002);
  assert.deepEqual([tokenNo(25), tokenNo(10002)], [25, "W2"]);
  // no timetable: the database's count went on from the waiting list's number
  assert.equal(wantedNumber("2026-01-05", 10, [], null, 10002, [{ number: 4, status: "waiting" }, { number: 10001, status: "waiting" }]), 5);
});
