export const APP_NAME = "YouTube";

/** `<title>` for a page, e.g. "Setup · YouTube". */
export function pageTitle(page: string): { title: string } {
  return { title: `${page} · ${APP_NAME}` };
}
