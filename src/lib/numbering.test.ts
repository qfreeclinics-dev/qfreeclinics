import test from "node:test";
import assert from "node:assert/strict";
import { releasedNumber, shownNumber, slotPosition, wantedNumber } from "./numbering.ts";

const DAY = "2026-03-02";
const at = (t: string) => `${DAY}T${t}:00+05:30`;
const windows = [{ start: 600, end: 720 }, { start: 1020, end: 1080 }]; // 10-12 and 17-18, 12 + 6 slots of 10 minutes

test("the number follows the time, whoever booked first", () => {
  assert.equal(slotPosition(DAY, 10, windows, at("10:00")), 1);
  assert.equal(wantedNumber(DAY, 10, windows, at("11:20"), 1, []), 9);
  assert.equal(wantedNumber(DAY, 10, windows, at("11:10"), 10, [{ number: 9, status: "waiting" }]), 8);
  assert.equal(wantedNumber(DAY, 10, windows, at("17:00"), 3, []), 13); // the evening continues after the morning
});

test("an extra patient comes after the last slot", () => {
  assert.equal(wantedNumber(DAY, 10, windows, null, 4, [{ number: 3, status: "waiting" }]), 19);
  assert.equal(wantedNumber(DAY, 10, windows, null, 20, [{ number: 19, status: "done" }]), 20);
});

test("without a timetable the number stays as counted", () => {
  assert.equal(wantedNumber(DAY, 10, [], null, 4, []), 4);
});

test("a cancelled token frees its number; a live one keeps it", () => {
  assert.equal(wantedNumber(DAY, 10, windows, at("11:20"), 12, [{ number: 9, status: "cancelled" }]), 9);
  assert.equal(wantedNumber(DAY, 10, windows, at("11:20"), 12, [{ number: 9, status: "serving" }]), 12);
  assert.ok(releasedNumber(57, 9) < 0);
  assert.notEqual(releasedNumber(57, 9), releasedNumber(58, 9));
  assert.equal(shownNumber(releasedNumber(57, 9)), 9);
  assert.equal(shownNumber(9), 9);
});
