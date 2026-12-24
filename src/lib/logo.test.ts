import test from "node:test";
import assert from "node:assert/strict";
import { cleanLogo, decodeLogo } from "./logo.ts";

// 1x1 transparent png
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

test("a real small png is accepted and decodes", () => {
  assert.equal(cleanLogo(PNG), PNG);
  const d = decodeLogo(PNG);
  assert.equal(d?.mime, "image/png");
  assert.equal(d?.bytes[0], 0x89);
});

test("svg, other types, wrong content and junk are refused", () => {
  assert.equal(cleanLogo("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="), null);
  assert.equal(cleanLogo("data:text/html;base64,PGgxPmhpPC9oMT4="), null);
  assert.equal(cleanLogo("data:image/png;base64,PGgxPmhpPC9oMT4="), null); // says png, is html
  assert.equal(cleanLogo("https://x.test/a.png"), null);
  assert.equal(cleanLogo(5), null);
  assert.equal(cleanLogo("data:image/png;base64," + "A".repeat(300_000)), null);
});
