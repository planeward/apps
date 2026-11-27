import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { knownLaunchOnly, parseEmbedUrl } from "./embed-url";

const options = {
  appOrigin: "https://embed.example.app",
  planewardOrigin: "https://app.planeward.com",
};

function rejects(value: string) {
  const result = parseEmbedUrl(value, options);
  assert.equal(result.ok, false, `${value} should be rejected`);
}

describe("parseEmbedUrl", () => {
  it("accepts a public https URL and normalizes it", () => {
    const result = parseEmbedUrl("  https://Example.com/tool?x=1  ", options);
    assert.ok(result.ok);
    assert.equal(result.url.href, "https://example.com/tool?x=1");
  });

  it("accepts the explicit default port", () => {
    const result = parseEmbedUrl("https://example.com:443/", options);
    assert.ok(result.ok);
    assert.equal(result.url.port, "");
  });

  it("rejects empty, unparsable and non-https URLs", () => {
    for (const value of [
      "",
      "   ",
      "example.com",
      "http://example.com",
      "ftp://example.com",
      "javascript:alert(1)",
      "data:text/html,hi",
    ]) {
      rejects(value);
    }
  });

  it("rejects URLs over 2048 characters", () => {
    const base = "https://example.com/";
    assert.ok(parseEmbedUrl(base + "a".repeat(2048 - base.length), options).ok);
    rejects(base + "a".repeat(2049 - base.length));
  });

  it("rejects credentials and custom ports", () => {
    rejects("https://user:pass@example.com/");
    rejects("https://user@example.com/");
    rejects("https://example.com:8443/");
  });

  it("rejects local and internal host names", () => {
    for (const value of [
      "https://localhost/",
      "https://LOCALHOST./",
      "https://app.localhost/",
      "https://printer.local/",
      "https://wiki.corp.internal/",
      "https://intranet/",
    ]) {
      rejects(value);
    }
  });

  it("rejects IP literals in every form", () => {
    for (const value of [
      "https://127.0.0.1/",
      "https://10.0.0.8/",
      "https://169.254.169.254/latest",
      "https://2130706433/",
      "https://0x7f000001/",
      "https://[::1]/",
      "https://[fd00::1]/",
    ]) {
      rejects(value);
    }
  });

  it("rejects the app's own origin and Planeward's", () => {
    rejects("https://embed.example.app/experience");
    rejects("https://app.planeward.com/workspaces");
    assert.ok(parseEmbedUrl("https://docs.planeward.com/", options).ok);
  });
});

describe("knownLaunchOnly", () => {
  it("flags claude.ai and its subdomains", () => {
    assert.equal(knownLaunchOnly("claude.ai"), true);
    assert.equal(knownLaunchOnly("Claude.AI."), true);
    assert.equal(knownLaunchOnly("artifacts.claude.ai"), true);
  });

  it("leaves look-alikes alone", () => {
    assert.equal(knownLaunchOnly("notclaude.ai"), false);
    assert.equal(knownLaunchOnly("claude.ai.example.com"), false);
    assert.equal(knownLaunchOnly("example.com"), false);
  });
});
