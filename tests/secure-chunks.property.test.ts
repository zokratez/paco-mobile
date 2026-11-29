// C5 (repo audit 2026-11-29): the old splitter `value.match(/.{1,1800}/g)` dropped
// newlines and allowed chunks up to 3,600+ UTF-8 bytes. Fix history: 2760f03, e3a667e.
import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { MAX_CHUNK_BYTES, splitIntoChunks, utf8ByteLength } from "../lib/secure-chunks.ts";

const oldSplit = (v: string) => v.match(new RegExp(`.{1,1800}`, "g")) ?? [];

test("round-trip: chunks join back to the exact input (any Unicode, incl. \\n)", () => {
  fc.assert(
    fc.property(fc.fullUnicodeString({ maxLength: 8000 }), (v) => {
      assert.equal(splitIntoChunks(v).join(""), v);
    }),
    { numRuns: 3000, seed: 1 },
  );
});

test("every chunk is non-empty and <= 2048 UTF-8 bytes", () => {
  fc.assert(
    fc.property(fc.fullUnicodeString({ maxLength: 8000 }), (v) => {
      for (const c of splitIntoChunks(v)) {
        assert.ok(c.length > 0);
        assert.ok(Buffer.byteLength(c, "utf8") <= MAX_CHUNK_BYTES);
      }
    }),
    { numRuns: 3000, seed: 2 },
  );
});

test("chunks never split a surrogate pair", () => {
  fc.assert(
    fc.property(fc.fullUnicodeString({ minLength: 1, maxLength: 6000 }), fc.integer({ min: 4, max: 64 }), (v, max) => {
      for (const c of splitIntoChunks(v, max)) {
        assert.ok(!/^[\uDC00-\uDFFF]/.test(c) && !/[\uD800-\uDBFF]$/.test(c));
      }
    }),
    { numRuns: 3000, seed: 3 },
  );
});

test("utf8ByteLength matches Buffer.byteLength for well-formed strings", () => {
  fc.assert(
    fc.property(fc.fullUnicodeString({ maxLength: 500 }), (v) => {
      assert.equal(utf8ByteLength(v), Buffer.byteLength(v, "utf8"));
    }),
    { numRuns: 5000, seed: 4 },
  );
});

test("chunk count is minimal for ASCII (ceil(len / 2048))", () => {
  fc.assert(
    fc.property(fc.asciiString({ maxLength: 10000 }), (v) => {
      assert.equal(splitIntoChunks(v).length, Math.ceil(v.length / MAX_CHUNK_BYTES));
    }),
    { numRuns: 2000, seed: 5 },
  );
});

test("regression C5: the old splitter fails these inputs, the new one passes", () => {
  const withNewline = "a".repeat(1000) + "\n" + "b".repeat(1000);
  const accents = "é".repeat(1801);
  assert.notEqual(oldSplit(withNewline).join(""), withNewline); // old dropped "\n"
  assert.ok(Math.max(...oldSplit("€".repeat(1801)).map((c) => Buffer.byteLength(c))) > MAX_CHUNK_BYTES);
  assert.equal(splitIntoChunks(withNewline).join(""), withNewline);
  assert.equal(splitIntoChunks(accents).join(""), accents);
  assert.ok(splitIntoChunks("€".repeat(1801)).every((c) => Buffer.byteLength(c) <= MAX_CHUNK_BYTES));
});
