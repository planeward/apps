/**
 * Which site URLs a channel may show. Pure, so the config form flags a bad
 * URL as staff type it, and the server enforces the same rules (on save and
 * on every redirect hop of the framability check).
 */

export const EMBED_URL_MAX = 2048;

export type EmbedUrlOptions = {
  /** This app's origin: the app must not frame itself. */
  appOrigin?: string;
  /** Planeward's origin: the host must not be framed inside its own app. */
  planewardOrigin?: string;
};

export type ParsedEmbedUrl =
  { ok: true; url: URL } | { ok: false; error: string };

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal"];
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

function originOf(value: string | undefined): string | null {
  if (!value || !URL.canParse(value)) return null;
  return new URL(value).origin;
}

/**
 * Validate a site URL: https only, at most 2048 characters, no credentials,
 * the default port, and a public host name (no localhost, `.local`,
 * `.internal`, single-label names or IP literals). The app's own origin and
 * Planeward's are rejected.
 */
export function parseEmbedUrl(
  input: string,
  options: EmbedUrlOptions = {}
): ParsedEmbedUrl {
  const value = input.trim();
  if (!value) return { ok: false, error: "Enter the site’s URL." };
  if (value.length > EMBED_URL_MAX) {
    return {
      ok: false,
      error: `Keep the URL under ${EMBED_URL_MAX} characters.`,
    };
  }
  if (!URL.canParse(value)) {
    return {
      ok: false,
      error: "Enter a full URL, starting with https://.",
    };
  }
  const url = new URL(value);
  if (url.protocol !== "https:") {
    return { ok: false, error: "Use an https:// URL." };
  }
  if (url.username || url.password) {
    return {
      ok: false,
      error: "Remove the user name and password from the URL.",
    };
  }
  // `URL` drops the default port, so anything left is a custom one.
  if (url.port) {
    return { ok: false, error: "Use the site’s default port." };
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    host === "localhost" ||
    BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    return { ok: false, error: "Use a public site, not a local address." };
  }
  // `URL` normalizes decimal and hex IPv4 forms to dotted quads.
  if (host.startsWith("[") || IPV4.test(host)) {
    return { ok: false, error: "Use the site’s domain name, not an IP." };
  }
  if (!host.includes(".")) {
    return { ok: false, error: "Use a public domain name." };
  }

  const blockedOrigins = [
    originOf(options.appOrigin),
    originOf(options.planewardOrigin),
  ];
  if (blockedOrigins.includes(url.origin)) {
    return { ok: false, error: "Pick a site outside Planeward and this app." };
  }

  return { ok: true, url };
}

/**
 * Hosts known to refuse framing everywhere. claude.ai sends
 * `frame-ancestors 'self'`, so its artifacts only work as a Launch card.
 */
export function knownLaunchOnly(host: string): boolean {
  const name = host.toLowerCase().replace(/\.$/, "");
  return name === "claude.ai" || name.endsWith(".claude.ai");
}
