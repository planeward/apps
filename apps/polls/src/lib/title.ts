export const APP_NAME = "Polls";

/** `<title>` for a page, e.g. "Setup · Polls". */
export function pageTitle(page: string): { title: string } {
  return { title: `${page} · ${APP_NAME}` };
}
