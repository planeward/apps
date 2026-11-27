const ISO_DURATION =
  /^P(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;

/**
 * Seconds in an ISO 8601 duration as the YouTube Data API returns it
 * (`PT4M13S`, `PT1H2M`, `P1DT2H`, `P0D` for live streams). Fractions are
 * rounded down to whole seconds. Null for anything else.
 */
export function parseIsoDuration(value: string): number | null {
  const match = ISO_DURATION.exec(value.trim());
  if (!match || value.trim().endsWith("T")) return null;
  const [, weeks, days, hours, minutes, seconds] = match;
  if (![weeks, days, hours, minutes, seconds].some(Boolean)) return null;
  const total =
    Number(weeks ?? 0) * 604_800 +
    Number(days ?? 0) * 86_400 +
    Number(hours ?? 0) * 3_600 +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0);
  return Math.floor(total);
}

/** `m:ss`, or `h:mm:ss` from an hour up: "4:32", "1:02:03". */
export function formatTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = String(safe % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}
