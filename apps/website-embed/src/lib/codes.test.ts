import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  codeViewState,
  maskCode,
  poolHealth,
  shouldApplyMembership,
  transitionCode,
  type CodeRecord,
  type CodeViewInput,
} from "./codes";

const base: CodeViewInput = {
  codesEnabled: true,
  held: null,
  membership: null,
  canClaim: true,
  available: 3,
};

describe("codeViewState", () => {
  it("is disabled when codes are off, whatever else holds", () => {
    assert.equal(
      codeViewState({
        ...base,
        codesEnabled: false,
        held: { status: "claimed" },
      }),
      "disabled"
    );
  });

  it("shows a held code, even without codes.claim or an empty pool", () => {
    assert.equal(
      codeViewState({ ...base, held: { status: "claimed" } }),
      "show"
    );
    assert.equal(
      codeViewState({
        ...base,
        held: { status: "claimed" },
        canClaim: false,
        available: 0,
      }),
      "show"
    );
  });

  it("hides the code for a suspended or revoked membership", () => {
    for (const membership of ["SUSPENDED", "REVOKED"] as const) {
      assert.equal(
        codeViewState({ ...base, membership, held: { status: "claimed" } }),
        "hidden_lapsed"
      );
      assert.equal(codeViewState({ ...base, membership }), "hidden_lapsed");
    }
    assert.equal(
      codeViewState({
        ...base,
        membership: "ACTIVE",
        held: { status: "claimed" },
      }),
      "show"
    );
  });

  it("reports a revoked code", () => {
    assert.equal(
      codeViewState({ ...base, held: { status: "revoked" } }),
      "revoked"
    );
  });

  it("checks the permission before the pool", () => {
    assert.equal(
      codeViewState({ ...base, canClaim: false, available: 0 }),
      "not_allowed"
    );
    assert.equal(codeViewState({ ...base, available: 0 }), "pool_empty");
    assert.equal(codeViewState(base), "can_claim");
  });
});

const now = new Date("2026-02-01T10:00:00Z");
const actor = { id: "staff_1", now };

const available: CodeRecord = {
  status: "available",
  memberId: null,
  memberName: null,
  holderKind: null,
  claimedAt: null,
  assignedBy: null,
  revokedAt: null,
  revokedBy: null,
  revokedReason: null,
};

const claimed: CodeRecord = {
  ...available,
  status: "claimed",
  memberId: "member_1",
  memberName: "Ada",
  holderKind: "member",
  claimedAt: new Date("2026-01-01T00:00:00Z"),
};

describe("transitionCode", () => {
  it("revokes available and claimed codes, keeping the holder", () => {
    const result = transitionCode(
      claimed,
      { type: "revoke", reason: " refund " },
      actor
    );
    assert.ok(result.ok && !result.delete);
    assert.deepEqual(result.next, {
      status: "revoked",
      revokedAt: now,
      revokedBy: "staff_1",
      revokedReason: "refund",
    });
    const plain = transitionCode(available, { type: "revoke" }, actor);
    assert.ok(plain.ok && !plain.delete);
    assert.equal(plain.next.revokedReason, null);
  });

  it("refuses to revoke twice", () => {
    const revoked = { ...claimed, status: "revoked" as const };
    assert.equal(transitionCode(revoked, { type: "revoke" }, actor).ok, false);
  });

  it("restores to the holder, or to the pool when it had none", () => {
    const revokedClaimed = {
      ...claimed,
      status: "revoked" as const,
      revokedAt: now,
      revokedBy: "staff_1",
      revokedReason: "x",
    };
    const toHolder = transitionCode(revokedClaimed, { type: "restore" }, actor);
    assert.ok(toHolder.ok && !toHolder.delete);
    assert.equal(toHolder.next.status, "claimed");
    assert.equal(toHolder.next.revokedAt, null);

    const toPool = transitionCode(
      { ...available, status: "revoked" },
      { type: "restore" },
      actor
    );
    assert.ok(toPool.ok && !toPool.delete);
    assert.equal(toPool.next.status, "available");

    assert.equal(transitionCode(claimed, { type: "restore" }, actor).ok, false);
  });

  it("releases only a claimed code and clears the holder", () => {
    const result = transitionCode(claimed, { type: "release" }, actor);
    assert.ok(result.ok && !result.delete);
    assert.deepEqual(result.next, {
      status: "available",
      memberId: null,
      memberName: null,
      holderKind: null,
      claimedAt: null,
      assignedBy: null,
    });
    assert.equal(
      transitionCode(available, { type: "release" }, actor).ok,
      false
    );
  });

  it("assigns only an available code", () => {
    const result = transitionCode(
      available,
      { type: "assign", memberId: "member_2", memberName: "Grace" },
      actor
    );
    assert.ok(result.ok && !result.delete);
    assert.deepEqual(result.next, {
      status: "claimed",
      memberId: "member_2",
      memberName: "Grace",
      holderKind: "member",
      claimedAt: now,
      assignedBy: "staff_1",
    });
    assert.equal(
      transitionCode(
        claimed,
        { type: "assign", memberId: "member_2", memberName: "Grace" },
        actor
      ).ok,
      false
    );
  });

  it("deletes only an available code", () => {
    assert.deepEqual(transitionCode(available, { type: "delete" }, actor), {
      ok: true,
      delete: true,
    });
    assert.equal(transitionCode(claimed, { type: "delete" }, actor).ok, false);
    assert.equal(
      transitionCode(
        { ...available, status: "revoked" },
        { type: "delete" },
        actor
      ).ok,
      false
    );
  });
});

describe("poolHealth", () => {
  it("is empty, low at or under the threshold, else ok", () => {
    const counts = { claimed: 4, revoked: 1 };
    assert.equal(poolHealth({ ...counts, available: 0 }, 10).level, "empty");
    assert.equal(poolHealth({ ...counts, available: 10 }, 10).level, "low");
    assert.equal(poolHealth({ ...counts, available: 11 }, 10).level, "ok");
    assert.equal(poolHealth({ ...counts, available: 1 }, 0).level, "ok");
    assert.deepEqual(poolHealth({ ...counts, available: 2 }, 5), {
      available: 2,
      claimed: 4,
      revoked: 1,
      level: "low",
      threshold: 5,
    });
  });
});

describe("shouldApplyMembership", () => {
  const stored = { eventAt: new Date("2026-03-01T12:00:00Z") };

  it("applies the first event and newer ones", () => {
    assert.equal(shouldApplyMembership(null, new Date()), true);
    assert.equal(
      shouldApplyMembership(stored, new Date("2026-03-01T12:00:01Z")),
      true
    );
    assert.equal(shouldApplyMembership(stored, stored.eventAt), true);
  });

  it("ignores older and invalid events", () => {
    assert.equal(
      shouldApplyMembership(stored, new Date("2026-03-01T11:59:59Z")),
      false
    );
    assert.equal(shouldApplyMembership(null, new Date("nope")), false);
  });
});

describe("maskCode", () => {
  it("keeps the last few characters", () => {
    assert.equal(maskCode("ABCD-EFGH-1234"), "••••••••1234");
    assert.equal(maskCode("AB12"), "••12");
    assert.equal(maskCode("X"), "•");
  });
});
