import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatTimestamp, parseIsoDuration } from "./duration";

describe("parseIsoDuration", () => {
  it("reads the durations the Data API returns", () => {
    assert.equal(parseIsoDuration("PT4M13S"), 253);
    assert.equal(parseIsoDuration("PT1H2M3S"), 3723);
    assert.equal(parseIsoDuration("PT1H"), 3600);
    assert.equal(parseIsoDuration("PT15M"), 900);
    assert.equal(parseIsoDuration("PT59S"), 59);
    assert.equal(parseIsoDuration("P1DT2H"), 93_600);
    assert.equal(parseIsoDuration("P1W"), 604_800);
    assert.equal(parseIsoDuration("PT1.5S"), 1);
  });

  it("reads P0D (live streams and premieres) as zero", () => {
    assert.equal(parseIsoDuration("P0D"), 0);
    assert.equal(parseIsoDuration("PT0S"), 0);
  });

  it("rejects anything else", () => {
    for (const value of ["", "P", "PT", "4:13", "PT4M13", "1H", "PT-1S"]) {
      assert.equal(parseIsoDuration(value), null, value);
    }
  });
});

describe("formatTimestamp", () => {
  it("formats m:ss under an hour and h:mm:ss above", () => {
    assert.equal(formatTimestamp(0), "0:00");
    assert.equal(formatTimestamp(272), "4:32");
    assert.equal(formatTimestamp(59.9), "0:59");
    assert.equal(formatTimestamp(3723), "1:02:03");
    assert.equal(formatTimestamp(-5), "0:00");
  });
});
