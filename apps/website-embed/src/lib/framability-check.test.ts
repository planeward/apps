import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkFramability } from "./framability-check";

type Call = { url: string; init: RequestInit | undefined };

/** A fetch that answers from `routes` and records every call. */
function fakeFetch(
  routes: Record<string, () => Response | Promise<Response>>
): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const impl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const route = routes[url];
    if (!route) throw new TypeError(`fetch failed: ${url}`);
    return route();
  };
  return { fetch: impl as typeof fetch, calls };
}

function redirect(location: string, status = 302) {
  return new Response(null, { status, headers: { location } });
}

const options = {
  appOrigin: "https://embed.example.app",
  planewardOrigin: "https://app.planeward.com",
  now: () => new Date("2026-01-01T00:00:00Z"),
};

describe("checkFramability", () => {
  it("evaluates the final response's headers", async () => {
    const { fetch, calls } = fakeFetch({
      "https://example.com/": () => new Response("<html>"),
    });
    const result = await checkFramability("https://example.com", {
      ...options,
      fetch,
    });
    assert.equal(result.verdict, "embeddable");
    assert.equal(result.finalUrl, "https://example.com/");
    assert.equal(result.checkedAt, "2026-01-01T00:00:00.000Z");
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.init?.redirect, "manual");
  });

  it("never reads the body", async () => {
    let pulled = 0;
    let cancelled = false;
    const body = new ReadableStream({
      pull(controller) {
        pulled++;
        controller.enqueue(new TextEncoder().encode("x"));
      },
      cancel() {
        cancelled = true;
      },
    });
    const { fetch } = fakeFetch({
      "https://example.com/": () => new Response(body),
    });
    await checkFramability("https://example.com/", { ...options, fetch });
    assert.equal(cancelled, true);
    assert.ok(pulled <= 1, "only the stream's initial pull may run");
  });

  it("follows redirects and re-validates every hop", async () => {
    const { fetch, calls } = fakeFetch({
      "https://example.com/": () => redirect("/start"),
      "https://example.com/start": () => redirect("https://tool.example.org/"),
      "https://tool.example.org/": () =>
        new Response(null, { headers: { "x-frame-options": "DENY" } }),
    });
    const result = await checkFramability("https://example.com/", {
      ...options,
      fetch,
    });
    assert.equal(result.verdict, "blocked");
    assert.equal(result.finalUrl, "https://tool.example.org/");
    assert.equal(calls.length, 3);
  });

  it("stops at a redirect to a private or insecure host", async () => {
    for (const target of [
      "https://169.254.169.254/latest/meta-data",
      "http://example.com/",
      "https://localhost/",
      "https://app.planeward.com/",
    ]) {
      const { fetch, calls } = fakeFetch({
        "https://example.com/": () => redirect(target),
      });
      const result = await checkFramability("https://example.com/", {
        ...options,
        fetch,
      });
      assert.equal(result.verdict, "blocked", target);
      assert.equal(calls.length, 1, `${target} must not be fetched`);
    }
  });

  it("gives up after 5 redirects", async () => {
    const routes: Record<string, () => Response> = {};
    for (let i = 0; i < 10; i++) {
      routes[`https://example.com/${i}`] = () =>
        redirect(`https://example.com/${i + 1}`);
    }
    const { fetch, calls } = fakeFetch(routes);
    const result = await checkFramability("https://example.com/0", {
      ...options,
      fetch,
    });
    assert.equal(result.verdict, "unknown");
    assert.equal(calls.length, 6);
  });

  it("flags claude.ai without fetching it", async () => {
    const { fetch, calls } = fakeFetch({});
    const result = await checkFramability(
      "https://claude.ai/public/artifacts/abc",
      { ...options, fetch }
    );
    assert.equal(result.verdict, "blocked");
    assert.equal(result.suggestedMode, "launch");
    assert.equal(calls.length, 0);
  });

  it("flags a redirect to claude.ai", async () => {
    const { fetch } = fakeFetch({
      "https://example.com/": () => redirect("https://claude.ai/x"),
    });
    const result = await checkFramability("https://example.com/", {
      ...options,
      fetch,
    });
    assert.equal(result.verdict, "blocked");
    assert.equal(result.finalUrl, "https://claude.ai/x");
  });

  it("rejects an invalid starting URL without fetching", async () => {
    const { fetch, calls } = fakeFetch({});
    const result = await checkFramability("http://example.com/", {
      ...options,
      fetch,
    });
    assert.equal(result.verdict, "blocked");
    assert.equal(calls.length, 0);
  });

  it("reports unknown on network errors and timeouts", async () => {
    const { fetch } = fakeFetch({});
    const failed = await checkFramability("https://down.example/", {
      ...options,
      fetch,
    });
    assert.equal(failed.verdict, "unknown");

    const slow = (async (_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason)
        );
      })) as typeof fetch;
    const timedOut = await checkFramability("https://slow.example/", {
      ...options,
      fetch: slow,
      timeoutMs: 20,
    });
    assert.equal(timedOut.verdict, "unknown");
    assert.match(timedOut.reasons[0] ?? "", /5 seconds/);
  });

  it("notes an error status", async () => {
    const { fetch } = fakeFetch({
      "https://example.com/": () => new Response(null, { status: 404 }),
    });
    const result = await checkFramability("https://example.com/", {
      ...options,
      fetch,
    });
    assert.equal(result.verdict, "embeddable");
    assert.ok(result.reasons.some((reason) => reason.includes("404")));
  });
});
