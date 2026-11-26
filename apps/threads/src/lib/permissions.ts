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
      key: "moderation.manage",
      name: "Moderate threads",
      description: "Pin, lock and delete threads from the dashboard.",
      default: "off",
    },
  ],
  community: [
    {
      key: "threads.create",
      name: "Start threads",
      description: "Start threads, and edit or delete your own.",
      default: "on",
    },
    {
      key: "comments.create",
      name: "Comment",
      description: "Comment on threads, and edit or delete your own comments.",
      default: "on",
    },
    {
      key: "reactions.add",
      name: "React",
      description: "Add emoji reactions to threads and comments.",
      default: "on",
    },
    {
      key: "threads.moderate",
      name: "Moderate threads",
      description: "Pin, lock and delete any thread or comment in the channel.",
      default: "off",
    },
  ],
});

export type AppPermission = PlanewardPermissionKey<typeof permissions>;
