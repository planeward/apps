import { definePermissions, type PlanewardPermissionKey } from "@planeward/sdk";

/**
 * The permissions this app declares, served at
 * `/.well-known/planeward-permissions`. Planeward reads them on install and on
 * "Refresh permissions", the workspace grants each key per role, and dashboard
 * tokens list the keys granted to that staff member. Leveling has no community
 * keys: members only read their own level and the leaderboard.
 */
export const permissions = definePermissions({
  dashboard: [
    {
      key: "levels.manage",
      name: "Manage levels",
      description:
        "Edit the level ladder, XP rules and level-up messages, and re-sync level badges.",
      default: "off",
    },
    {
      key: "xp.adjust",
      name: "Adjust XP",
      description: "Give or take XP from a member, with a reason.",
      default: "off",
    },
  ],
  community: [],
});

export type AppPermission = PlanewardPermissionKey<typeof permissions>;
