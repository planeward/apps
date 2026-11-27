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
      key: "embeds.manage",
      name: "Manage embedded sites",
      description: "Choose the site each channel shows and how it opens.",
      default: "off",
    },
    {
      key: "codes.manage",
      name: "Manage access codes",
      description:
        "See, import, assign and turn off the access codes members claim.",
      default: "off",
    },
  ],
  community: [
    {
      key: "codes.claim",
      name: "Claim an access code",
      description: "Get one access code from the channel's pool.",
      default: "on",
    },
    {
      key: "embed.configure",
      name: "Set up the channel's site",
      description:
        "Staff only: pick the site and display mode from inside the channel.",
      default: "off",
    },
  ],
});

export type AppPermission = PlanewardPermissionKey<typeof permissions>;
