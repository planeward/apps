import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MAX_CODE_LENGTH,
  MAX_IMPORT_CODES,
  parseCodes,
  parseCsvLine,
} from "./code-import";

describe("parseCsvLine", () => {
  it("splits fields and unquotes them", () => {
    assert.deepEqual(parseCsvLine('a, "b,c" ,"say ""hi"""'), [
      "a",
      "b,c",
      'say "hi"',
    ]);
    assert.deepEqual(parseCsvLine(""), [""]);
  });
});

describe("parseCodes", () => {
  it("reads one code per line, trimming and skipping blanks", () => {
    const result = parseCodes("  AAA-111 \n\nBBB-222\n   \nCCC-333\n");
    assert.deepEqual(result.codes, ["AAA-111", "BBB-222", "CCC-333"]);
    assert.equal(result.duplicates, 0);
    assert.deepEqual(result.invalid, []);
    assert.equal(result.error, null);
  });

  it("handles a BOM and CRLF or CR line endings", () => {
    const result = parseCodes("\uFEFFAAA\r\nBBB\rCCC");
    assert.deepEqual(result.codes, ["AAA", "BBB", "CCC"]);
  });

  it("dedupes and counts repeats", () => {
    const result = parseCodes("AAA\nBBB\nAAA\nAAA\n");
    assert.deepEqual(result.codes, ["AAA", "BBB"]);
    assert.equal(result.duplicates, 2);
  });

  it("is case-sensitive", () => {
    assert.deepEqual(parseCodes("abc\nABC").codes, ["abc", "ABC"]);
  });

  it("uses the code column of a CSV with a header", () => {
    const csv = 'email,Code,note\r\nx@y.z,"AAA,1",first\r\n,BBB,\r\n';
    assert.deepEqual(parseCodes(csv).codes, ["AAA,1", "BBB"]);
  });

  it("uses the first column of a CSV without a header", () => {
    assert.deepEqual(parseCodes('"AAA",batch-1\nBBB,batch-1').codes, [
      "AAA",
      "BBB",
    ]);
  });

  it("reports invalid codes with their line numbers", () => {
    const long = "x".repeat(MAX_CODE_LENGTH + 1);
    const result = parseCodes(`code\nOK\n${long}\n"",x\nbad\u0007code`);
    assert.deepEqual(result.codes, ["OK"]);
    assert.deepEqual(
      result.invalid.map((entry) => entry.line),
      [3, 4, 5]
    );
    assert.ok(result.invalid[0]!.value.length <= 40);
  });

  it("allows 128 printable characters, including non-ASCII", () => {
    const max = "é".repeat(MAX_CODE_LENGTH);
    assert.deepEqual(parseCodes(max).codes, [max]);
  });

  it(`refuses more than ${MAX_IMPORT_CODES} unique codes`, () => {
    const ok = Array.from({ length: MAX_IMPORT_CODES }, (_, i) => `C${i}`);
    assert.equal(parseCodes(ok.join("\n")).error, null);
    const tooMany = parseCodes([...ok, "ONE-MORE"].join("\n"));
    assert.match(tooMany.error ?? "", /5,000/);
  });
});
