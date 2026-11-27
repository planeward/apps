import { definePermissions, type PlanewardPermissionKey } from "@planeward/sdk";

/**
 * The permissions this app declares, served at
 * `/.well-known/planeward-permissions`. Planeward reads them on install and on
 * "Refresh permissions", the workspace grants each key, and the viewer token's
 * `permissions` claim lists the keys granted to that viewer: community keys in
 * experience tokens, dashboard keys in dashboard tokens.
 */
export const permissions = definePermissions({
  dashboard: [
    {
      key: "content.manage",
      name: "Edit channel pages",
      description:
        "Edit, publish, discard and restore any channel's page from the dashboard.",
      default: "off",
    },
  ],
  community: [
    {
      key: "content.edit",
      name: "Edit this channel's page",
      description:
        "Edit the draft, upload images, publish, and see and restore its history.",
      default: "off",
    },
  ],
});

export type AppPermission = PlanewardPermissionKey<typeof permissions>;
