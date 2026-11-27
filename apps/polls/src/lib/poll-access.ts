import type { AppViewerTokenClaims } from "@planeward/sdk/server";

import type { CreatorRole } from "./poll-constants";

export type AccessViewer = Pick<
  AppViewerTokenClaims,
  "sub" | "role" | "permissions"
>;

export type PollRights = {
  create: boolean;
  vote: boolean;
  manage: boolean;
  pin: boolean;
};

/**
 * What an experience viewer may do, in general or on `poll`. Admins get no
 * community keys automatically, so the admin role counts on its own for
 * create, manage and pin. A creator manages their own polls while they can
 * still create; member and staff ids are different namespaces, so the role
 * is part of "creator".
 */
export function pollRights(
  viewer: AccessViewer,
  poll?: { creatorId: string; creatorRole: CreatorRole }
): PollRights {
  const has = (key: string) => viewer.permissions.includes(key);
  const admin = viewer.role === "admin";
  const create = admin || has("polls.create");
  const moderator = admin || has("polls.manage");
  const creator =
    poll !== undefined &&
    poll.creatorId === viewer.sub &&
    poll.creatorRole === viewer.role;
  return {
    create,
    vote: has("polls.vote"),
    manage: moderator || (creator && create),
    pin: moderator,
  };
}
