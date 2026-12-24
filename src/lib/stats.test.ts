import test from "node:test";
import assert from "node:assert/strict";
import { buildStats, statRange, type StatTok } from "./stats.ts";

const tok = (o: Partial<StatTok>): StatTok => ({
  doctor_id: 1, day: "2026-01-05", status: "done", source: "online", called_at: "2026-01-05T04:00:00Z", finished_at: "2026-01-05T04:10:00Z", created_at: "2026-01-04T10:00:00Z", ...o,
});

test("buildStats counts statuses, sources, days and doctors", () => {
  const tokens = [
    tok({}),
    tok({ source: "guest", finished_at: "2026-01-05T04:20:00Z" }),
    tok({ status: "cancelled", source: "nurse", called_at: null, finished_at: null }),
    tok({ status: "skipped", source: "walkin", day: "2026-01-06", called_at: null, finished_at: null }),
    tok({ doctor_id: 2, day: "2026-01-06" }),
    tok({ day: "2025-12-01" }), // outside the range
    tok({ status: "waiting", day: "2026-01-06", called_at: null, finished_at: null }),
  ];
  const s = buildStats(tokens, [{ id: 1, name: "A" }, { id: 2, name: "B" }], "2026-01-05", "2026-01-07");
  assert.equal(s.total, 6);
  assert.equal(s.done, 3);
  assert.equal(s.cancelled, 1);
  assert.equal(s.skipped, 1);
  assert.equal(s.lostPercent, 40); // 2 of 5 closed
  assert.deepEqual(s.bySource, { online: 3, guest: 1, nurse: 1, walkin: 1 });
  assert.deepEqual(s.perDay.map((d) => [d.day, d.total, d.done]), [["2026-01-05", 3, 2], ["2026-01-06", 3, 1], ["2026-01-07", 0, 0]]);
  assert.equal(s.avgConsultMinutes, 13.3); // (10 + 20 + 10) / 3
  assert.deepEqual(s.perDoctor.map((d) => [d.doctorId, d.total, d.done, d.avgConsultMinutes]), [[1, 5, 2, 15], [2, 1, 1, 10]]);
});

test("buildStats on nothing", () => {
  const s = buildStats([], [], "2026-01-05", "2026-01-05");
  assert.equal(s.total, 0);
  assert.equal(s.lostPercent, 0);
  assert.equal(s.avgConsultMinutes, null);
  assert.equal(s.perDay.length, 1);
});

test("absurd or missing times are ignored", () => {
  const s = buildStats([tok({ finished_at: "2026-01-05T09:00:00Z" }), tok({ finished_at: "2026-01-05T03:00:00Z" })], [{ id: 1, name: "A" }], "2026-01-05", "2026-01-05");
  assert.equal(s.avgConsultMinutes, null);
});

test("buildStatsFromRows gives the same numbers as buildStats from single tokens", async () => {
  const { buildStatsFromRows, toRows } = await import("./stats.ts");
  const tk = (n: number, status: StatTok["status"], day: string, doctor_id = 1, mins: number | null = null): StatTok => ({
    doctor_id, day, status, source: n % 2 ? "online" : "walkin", created_at: day + "T04:00:00Z",
    called_at: mins === null ? null : day + "T05:00:00Z", finished_at: mins === null ? null : new Date(Date.parse(day + "T05:00:00Z") + mins * 60000).toISOString(),
  });
  const tokens = [tk(1, "done", "2026-01-05", 1, 10), tk(2, "done", "2026-01-05", 2, 7), tk(3, "skipped", "2026-01-06"), tk(4, "cancelled", "2026-01-06"), tk(5, "done", "2026-01-06", 1, 500)];
  const docs = [{ id: 1, name: "A" }, { id: 2, name: "B" }];
  const direct = buildStats(tokens, docs, "2026-01-05", "2026-01-07");
  const viaRows = buildStatsFromRows(toRows(tokens), docs, "2026-01-05", "2026-01-07");
  assert.deepEqual(viaRows, direct);
  assert.equal(direct.avgConsultMinutes, 8.5); // 500 minutes is ignored as absurd
  assert.equal(toRows(tokens).length < tokens.length + 1, true);
});

test("today, this month, last month and custom dates", () => {
  assert.deepEqual(statRange("today", "2026-01-15"), { from: "2026-01-15", to: "2026-01-15" });
  assert.deepEqual(statRange(null, "2026-01-15"), { from: "2026-01-15", to: "2026-01-15" });
  assert.deepEqual(statRange("month", "2026-01-15"), { from: "2026-01-01", to: "2026-01-15" });
  assert.deepEqual(statRange("prev", "2026-01-15"), { from: "2025-12-01", to: "2025-12-31" });
  assert.deepEqual(statRange("prev", "2026-03-01"), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(statRange("custom", "2026-01-15", "2025-12-20", "2026-01-10"), { from: "2025-12-20", to: "2026-01-10" });
  for (const [f, t] of [["2026-01-10", "2026-01-01"], ["2026-01-01", "2026-01-16"], ["2024-01-01", "2026-01-01"], ["2026-02-30", "2026-03-01"], [null, "2026-01-01"]])
    assert.equal(statRange("custom", "2026-01-15", f, t), null);
});
