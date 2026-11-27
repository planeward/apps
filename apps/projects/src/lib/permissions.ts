import { definePermissions, type PlanewardPermissionKey } from "@planeward/sdk";

/**
 * The permissions this app declares, served at
 * `/.well-known/planeward-permissions`. Planeward reads them on install and on
 * "Refresh permissions", the workspace grants each key, and the viewer token's
 * `permissions` claim lists the keys granted to that viewer: community keys in
 * experience tokens, dashboard keys in dashboard tokens.
 *
 * Reading your own boards needs only a valid viewer.
 */
export const permissions = definePermissions({
  dashboard: [
    {
      key: "boards.view",
      name: "View shared projects",
      description:
        "See, read-only, the projects members share with coaches from the dashboard.",
      default: "off",
    },
  ],
  community: [
    {
      key: "boards.use",
      name: "Use project boards",
      description:
        "Create, edit and share your own projects and tasks. Without it, existing boards are read-only.",
      default: "on",
    },
  ],
});

export type AppPermission = PlanewardPermissionKey<typeof permissions>;
