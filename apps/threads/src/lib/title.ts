export const APP_NAME = "Threads";

/** `<title>` for a page, e.g. "Setup · Threads". */
export function pageTitle(page: string): { title: string } {
  return { title: `${page} · ${APP_NAME}` };
}
