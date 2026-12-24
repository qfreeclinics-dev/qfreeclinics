import test from "node:test";
import assert from "node:assert/strict";
import { qrMatrix, qrPath } from "./qr.ts";

test("sizes follow the length of the text", () => {
  assert.equal(qrMatrix("hi").length, 21); // version 1
  assert.equal(qrMatrix("https://clinic.example.com/c/sri-murugan-clinic-k3f9").length, 17 + 4 * 4); // version 4
  assert.equal(qrMatrix("x".repeat(213)).length, 17 + 4 * 10);
  assert.throws(() => qrMatrix("x".repeat(214)), /QR_TOO_LONG/);
});

test("fixed patterns are in place", () => {
  const m = qrMatrix("https://example.com/c/abc");
  const n = m.length;
  // top-left finder: dark ring, light ring, dark centre
  assert.ok(m[0][0] && m[0][6] && m[6][0] && m[6][6]);
  assert.ok(!m[1][1] && !m[1][5]);
  assert.ok(m[3][3]);
  assert.ok(m[0][n - 1] && m[n - 1][0]); // other finders
  assert.ok(m[n - 8][8]); // dark module
  assert.ok(m[6][8] && !m[6][9]); // timing pattern
});

test("path data", () => {
  assert.equal(qrPath([[true, false], [false, true]]), "M0 0h1v1h-1zM1 1h1v1h-1z");
});
