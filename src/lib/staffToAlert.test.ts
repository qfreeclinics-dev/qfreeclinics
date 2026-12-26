import { test } from "node:test";
import assert from "node:assert/strict";
import { staffToAlert } from "./staffToAlert.ts";

const s = (mobile: string, role: "owner" | "nurse" | "doctor", over: object = {}) => ({ mobile, role, doctor_id: null as number | null, doctor_ids: null as number[] | null, active: true, ...over });

test("a patient's booking alerts the owner, its doctor and that doctor's nurses, except those who switched it off", () => {
  const staff = [
    s("owner", "owner"),
    s("offOwner", "owner", { notify: false }),
    s("doc", "doctor", { doctor_id: 1 }),
    s("otherDoc", "doctor", { doctor_id: 2 }),
    s("allNurse", "nurse"),
    s("oneNurse", "nurse", { doctor_ids: [1] }),
    s("otherNurse", "nurse", { doctor_ids: [2] }),
    s("offNurse", "nurse", { notify: false }),
    s("inactive", "nurse", { active: false }),
  ];
  assert.deepEqual(staffToAlert(staff, 1, "patient").map((x) => x.mobile), ["owner", "doc", "allNurse", "oneNurse"]);
  assert.deepEqual(staffToAlert(staff, 1, null).map((x) => x.mobile), ["owner", "doc", "allNurse", "oneNurse"]);
  // the clinic booked it itself
  for (const by of ["owner", "doc", "otherNurse"]) assert.deepEqual(staffToAlert(staff, 1, by), []);
});
