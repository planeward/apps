import {
  PlanewardApiError,
  type CommunityNotificationSend,
} from "@planeward/sdk/server";

/** Planeward accepts at most 100 members per send. */
const MAX_RECIPIENTS = 100;

/** Where a notification opens the app: a path on the app's own origin. */
export function threadHref(threadId: string): string {
  return `/experience?thread=${threadId}`;
}

function quoteTitle(title: string): string {
  const trimmed = title.length > 80 ? `${title.slice(0, 79)}…` : title;
  return `“${trimmed}”`;
}

function batches(
  memberIds: readonly string[],
  base: Omit<CommunityNotificationSend, "memberIds">
): CommunityNotificationSend[] {
  const sends: CommunityNotificationSend[] = [];
  for (let i = 0; i < memberIds.length; i += MAX_RECIPIENTS) {
    sends.push({ ...base, memberIds: memberIds.slice(i, i + MAX_RECIPIENTS) });
  }
  return sends;
}

type Actor = { id: string; name: string };
type ThreadRef = { id: string; title: string };

/**
 * After a new comment: mentioned members get "mentioned you", everyone else
 * involved (the thread author and earlier commenters) gets "replied". The
 * commenter is never notified, and nobody gets both.
 */
export function planCommentNotifications({
  thread,
  threadAuthorId,
  earlierCommenterIds,
  commentId,
  actor,
  mentionedIds,
}: {
  thread: ThreadRef;
  threadAuthorId: string;
  earlierCommenterIds: readonly string[];
  commentId: string;
  actor: Actor;
  mentionedIds: readonly string[];
}): CommunityNotificationSend[] {
  const mentioned = [...new Set(mentionedIds)].filter((id) => id !== actor.id);
  const skip = new Set([actor.id, ...mentioned]);
  const participants = [
    ...new Set([threadAuthorId, ...earlierCommenterIds]),
  ].filter((id) => !skip.has(id));
  const href = threadHref(thread.id);

  return [
    ...batches(mentioned, {
      body: `${actor.name} mentioned you in ${quoteTitle(thread.title)}`,
      href,
      key: `mention:${commentId}`,
    }),
    ...batches(participants, {
      body: `${actor.name} replied to ${quoteTitle(thread.title)}`,
      href,
      key: `comment:${commentId}`,
    }),
  ];
}

/**
 * "Mentioned you" for a new thread, or for the members an edit newly
 * mentions. `postId` is the thread or comment id; the per-member key keeps a
 * retried send from notifying anyone twice.
 */
export function planMentionNotifications({
  thread,
  postId,
  actor,
  mentionedIds,
}: {
  thread: ThreadRef;
  postId: string;
  actor: Actor;
  mentionedIds: readonly string[];
}): CommunityNotificationSend[] {
  const href = threadHref(thread.id);
  const body = `${actor.name} mentioned you in ${quoteTitle(thread.title)}`;
  return [...new Set(mentionedIds)]
    .filter((id) => id !== actor.id)
    .map((id) => ({
      memberIds: [id],
      body,
      href,
      key: `mention:${postId}:${id}`,
    }));
}

/**
 * Send each notification, logging failures. A notification is a nice-to-have:
 * it never fails the post that triggered it.
 */
export async function sendNotifications(
  sends: readonly CommunityNotificationSend[],
  send: (input: CommunityNotificationSend) => Promise<unknown>
): Promise<void> {
  const results = await Promise.allSettled(sends.map((input) => send(input)));
  for (const result of results) {
    if (result.status === "fulfilled") continue;
    const error = result.reason;
    if (error instanceof PlanewardApiError && error.missingScope) {
      console.warn(
        `[threads] notifications skipped: ${error.missingScope} not granted.`
      );
    } else {
      console.error("[threads] notification failed", error);
    }
  }
}
