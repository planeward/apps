export const APP_NAME = "Content";

/** `<title>` for a page, e.g. "Setup · Planeward App". */
export function pageTitle(page: string): { title: string } {
  return { title: `${page} · ${APP_NAME}` };
}
