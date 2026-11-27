import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { evaluateFramability } from "./framability";

const appOrigin = "https://embed.example.app";

function check(headers: Record<string, string> | [string, string][]) {
  return evaluateFramability(new Headers(headers), { appOrigin });
}

describe("evaluateFramability", () => {
  it("embeds a site with no framing headers", () => {
    const result = check({});
    assert.equal(result.verdict, "embeddable");
    assert.equal(result.suggestedMode, "embed");
  });

  describe("X-Frame-Options", () => {
    it("blocks DENY and SAMEORIGIN, in any case", () => {
      for (const value of ["DENY", "sameorigin", " SameOrigin "]) {
        const result = check({ "x-frame-options": value });
        assert.equal(result.verdict, "blocked", value);
        assert.equal(result.suggestedMode, "launch");
      }
    });

    it("ignores ALLOW-FROM like browsers do", () => {
      const result = check({
        "x-frame-options": "ALLOW-FROM https://embed.example.app",
      });
      assert.equal(result.verdict, "embeddable");
    });

    it("blocks when any repeated value blocks", () => {
      const result = check([
        ["x-frame-options", "ALLOW-FROM https://a.example"],
        ["x-frame-options", "DENY"],
      ]);
      assert.equal(result.verdict, "blocked");
    });
  });

  describe("CSP frame-ancestors", () => {
    it("blocks 'none' and an empty source list", () => {
      assert.equal(
        check({ "content-security-policy": "frame-ancestors 'none'" }).verdict,
        "blocked"
      );
      assert.equal(
        check({
          "content-security-policy": "default-src 'self'; frame-ancestors",
        }).verdict,
        "blocked"
      );
    });

    it("blocks 'self' (claude.ai's policy)", () => {
      const result = check({
        "content-security-policy":
          "default-src 'self'; frame-ancestors 'self'; script-src 'self'",
      });
      assert.equal(result.verdict, "blocked");
      assert.match(result.reasons[0] ?? "", /'self'/);
    });

    it("allows * and the https: scheme", () => {
      for (const value of [
        "frame-ancestors *",
        "frame-ancestors https:",
        "frame-ancestors 'self' https:",
        "frame-ancestors HTTPS:",
      ]) {
        const result = check({ "content-security-policy": value });
        assert.equal(result.verdict, "embeddable", value);
        assert.equal(result.suggestedMode, "embed");
      }
    });

    it("calls a host source that matches only the app restricted", () => {
      for (const value of [
        "frame-ancestors https://embed.example.app",
        "frame-ancestors embed.example.app",
        "frame-ancestors *.example.app",
        "frame-ancestors 'self' https://embed.example.app:443",
        "frame-ancestors https://embed.example.app:*",
      ]) {
        const result = check({ "content-security-policy": value });
        assert.equal(result.verdict, "restricted", value);
        assert.equal(result.suggestedMode, "launch");
      }
    });

    it("blocks host sources that don't match the app", () => {
      for (const value of [
        "frame-ancestors https://other.example",
        "frame-ancestors https://embed.example.app:8443",
        "frame-ancestors *.embed.example.app",
        "frame-ancestors wss://embed.example.app",
      ]) {
        assert.equal(
          check({ "content-security-policy": value }).verdict,
          "blocked",
          value
        );
      }
    });

    it("overrides X-Frame-Options", () => {
      const result = check({
        "content-security-policy": "frame-ancestors *",
        "x-frame-options": "DENY",
      });
      assert.equal(result.verdict, "embeddable");
      assert.ok(result.reasons.some((reason) => reason.includes("ignored")));
    });

    it("lets the most restrictive of several policies win", () => {
      const result = check([
        ["content-security-policy", "frame-ancestors *"],
        [
          "content-security-policy",
          "frame-ancestors https://embed.example.app",
        ],
      ]);
      assert.equal(result.verdict, "restricted");

      const blocked = check({
        "content-security-policy":
          "frame-ancestors https:, frame-ancestors 'none'",
      });
      assert.equal(blocked.verdict, "blocked");
    });

    it("uses only the first frame-ancestors in a policy", () => {
      const result = check({
        "content-security-policy": "frame-ancestors *; frame-ancestors 'none'",
      });
      assert.equal(result.verdict, "embeddable");
    });

    it("ignores policies without frame-ancestors, and Report-Only", () => {
      const result = check({
        "content-security-policy": "default-src 'self'",
        "content-security-policy-report-only": "frame-ancestors 'none'",
        "x-frame-options": "SAMEORIGIN",
      });
      // No enforced frame-ancestors, so X-Frame-Options decides.
      assert.equal(result.verdict, "blocked");
      assert.match(result.reasons[0] ?? "", /X-Frame-Options/);

      const open = check({
        "content-security-policy-report-only": "frame-ancestors 'none'",
      });
      assert.equal(open.verdict, "embeddable");
    });
  });
});
