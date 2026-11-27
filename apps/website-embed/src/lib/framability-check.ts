import {
  knownLaunchOnly,
  parseEmbedUrl,
  type EmbedUrlOptions,
} from "./embed-url";
import { evaluateFramability, type FramabilityResult } from "./framability";

export const MAX_REDIRECTS = 5;
export const CHECK_TIMEOUT_MS = 5000;

export type FramabilityCheckOptions = EmbedUrlOptions & {
  /** Injected for tests; the Worker's global `fetch` otherwise. */
  fetch?: typeof fetch;
  timeoutMs?: number;
  now?: () => Date;
};

const LAUNCH_ONLY: Omit<FramabilityResult, "finalUrl" | "checkedAt"> = {
  verdict: "blocked",
  reasons: [
    "claude.ai only lets its own pages frame it (frame-ancestors 'self'). Use a Launch card.",
  ],
  suggestedMode: "launch",
};

function isRedirect(status: number): boolean {
  return status >= 300 && status < 400;
}

/**
 * Fetch `input` from the server and read its framing headers. Redirects are
 * followed by hand (at most 5), and every hop goes through `parseEmbedUrl`
 * again, so a public URL can't bounce the check to a private host. The body
 * is never read. The whole check has one 5 second timeout.
 */
export async function checkFramability(
  input: string,
  options: FramabilityCheckOptions = {}
): Promise<FramabilityResult> {
  const fetchImpl = options.fetch ?? fetch;
  const checkedAt = (options.now?.() ?? new Date()).toISOString();
  const signal = AbortSignal.timeout(options.timeoutMs ?? CHECK_TIMEOUT_MS);

  let current = input;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = parseEmbedUrl(current, options);
    if (!parsed.ok) {
      return {
        verdict: "blocked",
        reasons: [
          hop === 0
            ? parsed.error
            : `It redirects to ${current}, which can't be shown: ${parsed.error}`,
        ],
        suggestedMode: "launch",
        finalUrl: current,
        checkedAt,
      };
    }
    const url = parsed.url;
    if (knownLaunchOnly(url.hostname)) {
      return { ...LAUNCH_ONLY, finalUrl: url.href, checkedAt };
    }

    let response: Response;
    try {
      response = await fetchImpl(url.href, {
        method: "GET",
        redirect: "manual",
        signal,
        headers: { Accept: "text/html,*/*;q=0.8" },
      });
    } catch (error) {
      const timedOut =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        verdict: "unknown",
        reasons: [
          timedOut
            ? "The site took longer than 5 seconds to answer."
            : "The site couldn't be reached from the server.",
        ],
        suggestedMode: "launch",
        finalUrl: url.href,
        checkedAt,
      };
    }
    // Headers are all we need; release the body without reading it.
    void response.body?.cancel().catch(() => {});

    const location = response.headers.get("location");
    if (isRedirect(response.status) && location) {
      if (!URL.canParse(location, url)) {
        return {
          verdict: "unknown",
          reasons: ["The site redirects to an invalid URL."],
          suggestedMode: "launch",
          finalUrl: url.href,
          checkedAt,
        };
      }
      current = new URL(location, url).href;
      continue;
    }

    const result = evaluateFramability(response.headers, options);
    if (response.status >= 400) {
      result.reasons.push(
        `The site answered ${response.status}, so members may see an error page.`
      );
    }
    return { ...result, finalUrl: url.href, checkedAt };
  }

  return {
    verdict: "unknown",
    reasons: [`The site redirects more than ${MAX_REDIRECTS} times.`],
    suggestedMode: "launch",
    finalUrl: current,
    checkedAt,
  };
}
