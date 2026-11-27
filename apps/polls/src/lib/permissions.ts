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
      key: "dashboard.manage",
      name: "Manage polls",
      description:
        "Create, close, reopen, pin and delete polls in any of the app's channels.",
      default: "on",
    },
    {
      key: "announce.send",
      name: "Announce polls",
      description: "Post a poll to a text channel as the app.",
      default: "off",
    },
  ],
  community: [
    {
      key: "polls.vote",
      name: "Vote",
      description: "Vote in polls, and change or remove your vote.",
      default: "on",
    },
    {
      key: "polls.create",
      name: "Create polls",
      description: "Start polls, and close, reopen or delete your own.",
      default: "off",
    },
    {
      key: "polls.manage",
      name: "Manage polls",
      description: "Close, reopen, pin and delete any poll in the channel.",
      default: "off",
    },
  ],
});

export type AppPermission = PlanewardPermissionKey<typeof permissions>;
