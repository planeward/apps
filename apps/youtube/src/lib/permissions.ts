import { definePermissions, type PlanewardPermissionKey } from "@planeward/sdk";

/**
 * The permissions this app declares, served at
 * `/.well-known/planeward-permissions`. Planeward reads them on install and on
 * "Refresh permissions", the workspace grants each key, and the viewer token's
 * `permissions` claim lists the keys granted to that viewer: community keys in
 * experience tokens, dashboard keys in dashboard tokens. Watching needs no key.
 */
export const permissions = definePermissions({
  dashboard: [
    {
      key: "videos.manage",
      name: "Manage video series",
      description:
        "Add, import, sync, reorder and remove videos, and change series settings.",
      default: "off",
    },
  ],
  community: [
    {
      key: "progress.track",
      name: "Track progress",
      description:
        "Save watch progress, mark videos watched and earn the badge.",
      default: "on",
    },
    {
      key: "series.edit",
      name: "Edit the series in place",
      description:
        "Staff only: edit this channel's series from the channel itself.",
      default: "off",
    },
  ],
});

export type AppPermission = PlanewardPermissionKey<typeof permissions>;
