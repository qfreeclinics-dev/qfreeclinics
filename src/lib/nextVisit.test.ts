import test from "node:test";
import assert from "node:assert/strict";
import { bucketOf, dueAfter, isBooked, reminderOn, validDue, type NextVisit } from "./nextVisit.ts";

test("one week, two weeks, one month", () => {
  assert.equal(dueAfter("2027-01-02", "1w"), "2027-01-09");
  assert.equal(dueAfter("2027-01-02", "2w"), "2027-01-16");
  assert.equal(dueAfter("2027-01-31", "1m"), "2027-02-28");
  assert.equal(dueAfter("2027-12-15", "1m"), "2028-01-15");
});

test("only a date in the coming year", () => {
  assert.equal(validDue("2027-01-03", "2027-01-02"), "2027-01-03");
  assert.equal(validDue("2027-01-02", "2027-01-02"), null);
  assert.equal(validDue("2028-02-01", "2027-01-02"), null);
  assert.equal(validDue("soon", "2027-01-02"), null);
});

const v = { mobile: "9000000001", name: "Priya", due_on: "2027-02-01", created_at: "2027-01-02T05:00:00Z" } as NextVisit;
const tok = { mobile: "9000000001", name: " priya ", day: "2027-02-01", created_at: "2027-01-30T05:00:00Z" };

test("a token of the same person near the date means booked", () => {
  assert.equal(isBooked(v, [tok]), true);
  assert.equal(isBooked(v, [{ ...tok, name: "Kavin" }]), false); // somebody else on the family's phone
  assert.equal(isBooked(v, [{ ...tok, day: "2027-01-02" }]), false); // far from the date
  assert.equal(isBooked(v, [{ ...tok, created_at: "2027-01-01T05:00:00Z" }]), false); // taken before the visit was noted
  assert.equal(isBooked({ ...v, mobile: null }, [{ ...tok, mobile: null }]), false);
});

test("tabs and reminders", () => {
  assert.equal(bucketOf("2027-01-09", false, "2027-01-02"), "week");
  assert.equal(bucketOf("2027-01-10", false, "2027-01-02"), "later");
  assert.equal(bucketOf("2027-01-01", false, "2027-01-02"), "missed");
  assert.equal(bucketOf("2027-01-01", true, "2027-01-02"), null);
  assert.equal(reminderOn("2027-01-04", "2027-01-02"), "before");
  assert.equal(reminderOn("2027-01-02", "2027-01-02"), "day");
  assert.equal(reminderOn("2027-01-03", "2027-01-02"), null);
});
