import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseClosesAt, parsePollInput } from "./poll-input";

const NOW = new Date("2026-11-27T12:00:00.000Z");
const MINUTE = 60_000;

function valid(overrides: Record<string, unknown> = {}) {
  return {
    question: "Where should we meet?",
    options: ["Online", "In person"],
    ...overrides,
  };
}

function error(raw: unknown): string {
  const result = parsePollInput(raw, NOW);
  assert.equal(result.ok, false);
  return result.ok ? "" : result.error;
}

describe("parsePollInput", () => {
  it("accepts a minimal poll with defaults", () => {
    const result = parsePollInput(valid(), NOW);
    assert.deepEqual(result, {
      ok: true,
      data: {
        question: "Where should we meet?",
        options: ["Online", "In person"],
        multiple: false,
        maxChoices: null,
        anonymous: false,
        resultsVisibility: "always",
        closesAt: null,
      },
    });
  });

  it("trims the question and options", () => {
    const result = parsePollInput(
      valid({ question: "  Q?  ", options: [" a ", " b"] }),
      NOW
    );
    assert.ok(result.ok);
    assert.equal(result.data.question, "Q?");
    assert.deepEqual(result.data.options, ["a", "b"]);
  });

  it("limits the question to 1–200 characters", () => {
    assert.match(error(valid({ question: "   " })), /Ask a question/);
    assert.match(error(valid({ question: "x".repeat(201) })), /200/);
    assert.ok(parsePollInput(valid({ question: "x".repeat(200) }), NOW).ok);
  });

  it("needs 2–10 options of 1–80 characters", () => {
    assert.match(error(valid({ options: ["only"] })), /at least 2/);
    const eleven = Array.from({ length: 11 }, (_, i) => `o${i}`);
    assert.match(error(valid({ options: eleven })), /up to 10/);
    assert.ok(parsePollInput(valid({ options: eleven.slice(0, 10) }), NOW).ok);
    assert.match(error(valid({ options: ["a", " "] })), /empty/);
    assert.match(error(valid({ options: ["a", "x".repeat(81)] })), /80/);
  });

  it("rejects options that differ only in case", () => {
    assert.match(error(valid({ options: ["Yes", "yes "] })), /unique/);
  });

  it("allows maxChoices only for multiple choice, from 2 to the option count", () => {
    assert.match(error(valid({ maxChoices: 2 })), /multiple choice/);
    const three = ["a", "b", "c"];
    assert.match(
      error(valid({ options: three, multiple: true, maxChoices: 1 })),
      /from 2 to 3/
    );
    assert.match(
      error(valid({ options: three, multiple: true, maxChoices: 4 })),
      /from 2 to 3/
    );
    const ok = parsePollInput(
      valid({ options: three, multiple: true, maxChoices: 3 }),
      NOW
    );
    assert.ok(ok.ok);
    assert.equal(ok.data.maxChoices, 3);
    const unlimited = parsePollInput(
      valid({ multiple: true, maxChoices: null }),
      NOW
    );
    assert.ok(unlimited.ok);
    assert.equal(unlimited.data.maxChoices, null);
  });

  it("rejects an unknown results visibility", () => {
    assert.ok(error(valid({ resultsVisibility: "never" })));
  });

  it("rejects a body that isn't an object", () => {
    assert.ok(error(null));
    assert.ok(error("poll"));
  });

  it("takes a closing time from 5 minutes to 1 year ahead", () => {
    const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
    assert.match(error(valid({ closesAt: at(4 * MINUTE) })), /5 minutes/);
    assert.match(
      error(valid({ closesAt: at(366 * 24 * 60 * MINUTE) })),
      /within a year/
    );
    assert.match(error(valid({ closesAt: "tomorrow" })), /valid closing/);
    const ok = parsePollInput(valid({ closesAt: at(5 * MINUTE) }), NOW);
    assert.ok(ok.ok);
    assert.equal(ok.data.closesAt?.getTime(), NOW.getTime() + 5 * MINUTE);
  });
});

describe("parseClosesAt", () => {
  it("passes null and undefined through", () => {
    assert.deepEqual(parseClosesAt(null, NOW), { ok: true, data: null });
    assert.deepEqual(parseClosesAt(undefined, NOW), {
      ok: true,
      data: undefined,
    });
  });

  it("accepts an offset", () => {
    const result = parseClosesAt("2026-11-28T12:00:00+02:00", NOW);
    assert.ok(result.ok);
    assert.equal(result.data?.toISOString(), "2026-11-28T10:00:00.000Z");
  });
});
