export const APP_NAME = "Website Embed";

/** `<title>` for a page, e.g. "Setup · Website Embed". */
export function pageTitle(page: string): { title: string } {
  return { title: `${page} · ${APP_NAME}` };
}
