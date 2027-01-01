import test from "node:test";
import assert from "node:assert/strict";
import { parseVoice } from "./voice.ts";

test("a name and a number said together", () => {
  assert.deepEqual(parseVoice("ravi kumar 98765 43210"), { name: "Ravi Kumar", mobile: "9876543210" });
  assert.deepEqual(parseVoice("Name is Meena. mobile number 9876543210."), { name: "Meena", mobile: "9876543210" });
});

test("digits said as words, with double and triple", () => {
  assert.equal(parseVoice("nine eight double seven six triple five one zero").mobile, "9877655510");
  assert.equal(parseVoice("plus 91 98765 43210").mobile, "9876543210");
});

test("only a name, or nothing", () => {
  assert.deepEqual(parseVoice("s. priya"), { name: "S Priya", mobile: "" });
  assert.deepEqual(parseVoice(""), { name: "", mobile: "" });
});
