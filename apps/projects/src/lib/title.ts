export const APP_NAME = "Projects";

/** `<title>` for a page, e.g. "Setup · Projects". */
export function pageTitle(page: string): { title: string } {
  return { title: `${page} · ${APP_NAME}` };
}
