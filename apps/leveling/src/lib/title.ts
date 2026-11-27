export const APP_NAME = "Leveling";

/** `<title>` for a page, e.g. "Setup · Leveling". */
export function pageTitle(page: string): { title: string } {
  return { title: `${page} · ${APP_NAME}` };
}
