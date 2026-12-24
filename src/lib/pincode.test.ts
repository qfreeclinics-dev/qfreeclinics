import test from "node:test";
import assert from "node:assert/strict";
import { joinPincode, splitPincode } from "./pincode.ts";

test("a PIN code kept in the address comes back as its own field", () => {
  for (const [address, pincode] of [["12 Main Road", "636001"], [null, "636001"], ["4-5, North Street", null], [null, null]] as const) {
    const back = splitPincode<{ address: string | null; pincode?: string | null }>({ address: joinPincode(address, pincode) });
    assert.equal(back.address, address);
    assert.equal(back.pincode ?? null, pincode);
  }
});

test("a real pincode column wins over the address", () => {
  const c = { address: "Plot - 600001", pincode: "636001" };
  assert.deepEqual(splitPincode(c), c);
});
