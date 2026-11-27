/**
 * Whether a site lets this app frame it, from its response headers. The
 * embedded site sits two frames deep (Planeward community page › this app ›
 * the site), and browsers check `frame-ancestors` against every ancestor, so
 * a policy that names only this app still fails on the Planeward host.
 */

export type FramabilityVerdict =
  "embeddable" | "restricted" | "blocked" | "unknown";

export type FramabilityResult = {
  verdict: FramabilityVerdict;
  reasons: string[];
  suggestedMode: "embed" | "launch";
  /** Set by the server check: where the redirects ended. */
  finalUrl?: string;
  /** Set by the server check, ISO 8601. */
  checkedAt?: string;
};

type PolicyVerdict = "embeddable" | "restricted" | "blocked";

const SEVERITY: Record<PolicyVerdict, number> = {
  embeddable: 0,
  restricted: 1,
  blocked: 2,
};

const SCHEME_SOURCE = /^[a-z][a-z0-9+.-]*:$/;
const HOST_SOURCE =
  /^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*|\*\.[^:/]+|[^:/*]+)(?::(\d+|\*))?(?:\/.*)?$/;

function defaultPort(protocol: string): string {
  return protocol === "https:" ? "443" : protocol === "http:" ? "80" : "";
}

/** CSP3 host-source matching, for one ancestor origin. */
function hostSourceMatches(source: string, origin: URL): boolean {
  const match = HOST_SOURCE.exec(source);
  if (!match) return false;
  const [, scheme, host = "", port] = match;

  // No scheme means the protected resource's, which is https here.
  const sourceScheme = `${scheme ?? "https"}:`;
  const schemeOk =
    sourceScheme === origin.protocol ||
    (sourceScheme === "http:" && origin.protocol === "https:");
  if (!schemeOk) return false;

  const hostname = origin.hostname.toLowerCase();
  if (host === "*") {
    // `scheme://*` matches any host.
  } else if (host.startsWith("*.")) {
    if (!hostname.endsWith(host.slice(1))) return false;
  } else if (host !== hostname) {
    return false;
  }

  if (port === "*") return true;
  const originPort = origin.port || defaultPort(origin.protocol);
  // No port means the scheme's default (an http source upgrades to 443).
  return originPort === (port ?? defaultPort(origin.protocol));
}

function evaluateFrameAncestors(
  value: string,
  appOrigin: URL | null
): { verdict: PolicyVerdict; reason: string } {
  const sources = value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((source) => source.toLowerCase());
  // `'none'` only counts on its own; next to other sources it is ignored.
  const listed = sources.filter((source) => source !== "'none'");

  if (listed.length === 0) {
    return {
      verdict: "blocked",
      reason: "CSP frame-ancestors 'none': the site can't be framed anywhere.",
    };
  }
  if (listed.includes("*")) {
    return {
      verdict: "embeddable",
      reason: "CSP frame-ancestors * allows any site.",
    };
  }
  const scheme = listed.find(
    (source) =>
      SCHEME_SOURCE.test(source) && (source === "https:" || source === "http:")
  );
  if (scheme) {
    return {
      verdict: "embeddable",
      reason: `CSP frame-ancestors ${scheme} allows any https site.`,
    };
  }
  if (
    appOrigin &&
    listed.some(
      (source) =>
        !source.startsWith("'") &&
        !SCHEME_SOURCE.test(source) &&
        hostSourceMatches(source, appOrigin)
    )
  ) {
    return {
      verdict: "restricted",
      reason:
        "CSP frame-ancestors lists this app, but not the Planeward community page around it.",
    };
  }
  return {
    verdict: "blocked",
    reason: listed.includes("'self'")
      ? "CSP frame-ancestors 'self': only the site itself can frame it."
      : `CSP frame-ancestors allows only ${listed.join(" ")}.`,
  };
}

/** `frame-ancestors` values from every enforced CSP policy in the headers. */
function frameAncestorsPolicies(headers: Headers): string[] {
  const csp = headers.get("content-security-policy");
  if (!csp) return [];
  // Several CSP headers arrive joined with ", "; each is its own policy.
  const values: string[] = [];
  for (const policy of csp.split(",")) {
    for (const directive of policy.split(";")) {
      const trimmed = directive.trim();
      const [name, ...rest] = trimmed.split(/\s+/);
      if (name?.toLowerCase() === "frame-ancestors") {
        values.push(rest.join(" "));
        break; // Only the first frame-ancestors in a policy counts.
      }
    }
  }
  return values;
}

/**
 * Decide from response headers whether browsers will show the site in this
 * app's iframe. CSP `frame-ancestors` (every enforced policy, the most
 * restrictive wins) overrides `X-Frame-Options`; `DENY` and `SAMEORIGIN`
 * block, `ALLOW-FROM` is ignored as browsers do. Report-Only policies don't
 * block anything, so they're not read.
 */
export function evaluateFramability(
  headers: Headers,
  options: { appOrigin?: string } = {}
): FramabilityResult {
  const appOrigin =
    options.appOrigin && URL.canParse(options.appOrigin)
      ? new URL(options.appOrigin)
      : null;
  const policies = frameAncestorsPolicies(headers);

  if (policies.length > 0) {
    const results = policies.map((value) =>
      evaluateFrameAncestors(value, appOrigin)
    );
    const worst = results.reduce((a, b) =>
      SEVERITY[b.verdict] > SEVERITY[a.verdict] ? b : a
    );
    const reasons = [...new Set(results.map((result) => result.reason))];
    if (headers.get("x-frame-options")) {
      reasons.push(
        "X-Frame-Options is ignored because CSP frame-ancestors is set."
      );
    }
    return {
      verdict: worst.verdict,
      reasons,
      suggestedMode: worst.verdict === "embeddable" ? "embed" : "launch",
    };
  }

  const xfo = headers.get("x-frame-options");
  if (xfo) {
    const values = xfo
      .split(",")
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean);
    const blocking = values.find(
      (value) => value === "DENY" || value === "SAMEORIGIN"
    );
    if (blocking) {
      return {
        verdict: "blocked",
        reasons: [
          `X-Frame-Options ${blocking}: browsers won't show the site in a frame.`,
        ],
        suggestedMode: "launch",
      };
    }
    return {
      verdict: "embeddable",
      reasons: [`X-Frame-Options ${values.join(", ")} is ignored by browsers.`],
      suggestedMode: "embed",
    };
  }

  return {
    verdict: "embeddable",
    reasons: ["The site sends no framing restrictions."],
    suggestedMode: "embed",
  };
}
