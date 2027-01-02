import test from "node:test";
import assert from "node:assert/strict";
import { smsText } from "./texts.ts";

const v = { clinic: "Sri Clinic", doctor: "Dr Kumar", n: 12, ahead: 3, when: "05 Jan, 10:30", until: "11:20", mins: 25, url: "https://x.test/t/ABC" };

test("every text fills all its values", () => {
  for (const kind of ["booked", "near", "called", "leave", "break", "resume", "closed"] as const)
      for (const ahead of [0, 1, 3, 5]) {
        const s = smsText(kind, { ...v, ahead });
        assert.ok(!s.includes("{") && !s.includes("}"), `${kind}: ${s}`);
        assert.ok(s.includes("Sri Clinic") && s.includes("12") && s.includes("Dr Kumar"), `${kind}`);
        assert.ok(s.length < 260, `${kind} is too long for one message`);
      }
});

test("near text names how many are ahead, with special wording for 1 and 0", () => {
  assert.match(smsText("near", v), /3 patient/);
  assert.match(smsText("near", { ...v, ahead: 1 }), /Only 1 patient/);
  assert.match(smsText("near", { ...v, ahead: 0 }), /You are next/);
  assert.match(smsText("booked", v), /10:30/);
});

test("the visit done message names the patient, and the next visit when one is noted", () => {
  const v = { clinic: "City Clinic", doctor: "Dr. Arun", n: 4, name: "Meena" };
  assert.match(smsText("done", v), /^City Clinic: Meena, your visit with Dr\. Arun is done\. Thank you/);
  assert.match(smsText("done", { ...v, next: " Next visit: 15-01-2027." }), /is done\. Next visit: 15-01-2027\. Thank you/);
});

test("alerts say when to expect the turn", () => {
  const v = { clinic: "City Clinic", doctor: "Dr. Arun", n: 4, ahead: 5, eta: " Expected about 5:50 PM.", url: "" };
  assert.match(smsText("near", v), /5 patient\(s\) before you\. Expected about 5:50 PM\. Please come/);
});
