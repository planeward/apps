import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { validateBallot } from "./ballot";

const OPTIONS = ["a", "b", "c", "d"];
const single = { multiple: false, maxChoices: null };

describe("validateBallot", () => {
  it("accepts one pick on a single-choice poll", () => {
    assert.deepEqual(validateBallot(single, ["b"], OPTIONS), {
      ok: true,
      optionIds: ["b"],
    });
  });

  it("rejects no picks", () => {
    assert.deepEqual(validateBallot(single, [], OPTIONS), {
      ok: false,
      error: "Pick an option.",
    });
  });

  it("rejects two picks on a single-choice poll", () => {
    assert.deepEqual(validateBallot(single, ["a", "b"], OPTIONS), {
      ok: false,
      error: "Pick one option.",
    });
  });

  it("counts a repeated pick once", () => {
    assert.deepEqual(validateBallot(single, ["a", "a"], OPTIONS), {
      ok: true,
      optionIds: ["a"],
    });
  });

  it("rejects options from another poll", () => {
    assert.deepEqual(validateBallot(single, ["z"], OPTIONS), {
      ok: false,
      error: "That option isn't in this poll.",
    });
  });

  it("allows up to maxChoices on multiple choice", () => {
    const rules = { multiple: true, maxChoices: 2 };
    assert.ok(validateBallot(rules, ["a", "c"], OPTIONS).ok);
    assert.deepEqual(validateBallot(rules, ["a", "b", "c"], OPTIONS), {
      ok: false,
      error: "Pick up to 2 options.",
    });
  });

  it("allows every option when multiple choice has no limit", () => {
    const rules = { multiple: true, maxChoices: null };
    assert.deepEqual(validateBallot(rules, OPTIONS, OPTIONS), {
      ok: true,
      optionIds: OPTIONS,
    });
  });
});
