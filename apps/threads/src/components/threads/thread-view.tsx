import { useState, type ReactNode } from "react";

import {
  ArrowLeftIcon,
  EllipsisIcon,
  LockIcon,
  LockOpenIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";

import { can } from "@repo/planeward/client";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { ImageProvider } from "@repo/ui/components/editor/image-node";
import { MentionProvider } from "@repo/ui/components/editor/mention-node";
import {
  RichContentReadOnly,
  type Value,
} from "@repo/ui/components/editor/rich-content-editor";
import { Separator } from "@repo/ui/components/separator";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/tooltip";
import { cn } from "@repo/ui/lib/utils";

import { CommunityAvatar } from "@/components/community-avatar";
import { useThread, useThreadMutation } from "@/lib/queries";
import type { ReactionEmoji } from "@/lib/reactions";
import { formatDateTime, formatRelativeTime } from "@/lib/time";
import type { CommentJson, ThreadDetailJson } from "@/lib/types";
import { useViewerClaims } from "@/lib/use-viewer-claims";

import { CommentBody } from "./comment-body";
import { CommentComposer, type CommentDraft } from "./comment-composer";
import { ConfirmDeleteDialog } from "./confirm-delete-dialog";
import { ReactionChips } from "./reaction-chips";
import { ThreadForm, type ThreadDraft } from "./thread-form";

type Abilities = {
  selfId: string | null;
  canComment: boolean;
  canReact: boolean;
  canCreate: boolean;
  canModerate: boolean;
};

function useAbilities(): Abilities {
  const claims = useViewerClaims();
  return {
    selfId: claims?.sub ?? null,
    canComment: can(claims, "comments.create"),
    canReact: can(claims, "reactions.add"),
    canCreate: can(claims, "threads.create"),
    canModerate: can(claims, "threads.moderate"),
  };
}

function toastError(error: unknown) {
  toast.error(error instanceof Error ? error.message : String(error));
}

/** Ghost icon button with a tooltip, like Planeward's message actions. */
function ActionIcon({
  label,
  onClick,
  destructive,
  children,
}: {
  label: string;
  onClick: () => void;
  destructive?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            onClick={onClick}
            className={cn(destructive && "hover:text-destructive")}
          >
            {children}
          </Button>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function AuthorLine({
  name,
  avatar,
  createdAt,
  edited,
  size,
}: {
  name: string;
  avatar: string | null;
  createdAt: string;
  edited: boolean;
  size: number;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <CommunityAvatar name={name} src={avatar} size={size} />
      <span className="truncate text-sm font-semibold">{name}</span>
      <time
        className="text-muted-foreground text-xs"
        dateTime={createdAt}
        title={formatDateTime(createdAt)}
      >
        {formatRelativeTime(createdAt)}
      </time>
      {edited ? (
        <span className="text-muted-foreground text-xs">(edited)</span>
      ) : null}
    </div>
  );
}

/** A comment's attached images; each opens full size in a new tab. */
function CommentImages({ images }: { images: CommentJson["images"] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {images.map((image) => (
        <a
          key={image.id}
          href={image.url}
          target="_blank"
          rel="noopener noreferrer"
          className="focus-visible:ring-ring block overflow-hidden rounded-lg border outline-none focus-visible:ring-2"
        >
          <img
            src={image.url}
            alt=""
            loading="lazy"
            className={cn(
              "block object-cover",
              images.length === 1 ? "max-h-80 max-w-full" : "size-40"
            )}
          />
        </a>
      ))}
    </div>
  );
}

function CommentRow({
  thread,
  comment,
  abilities,
  onReact,
}: {
  thread: ThreadDetailJson;
  comment: CommentJson;
  abilities: Abilities;
  onReact: (emoji: ReactionEmoji) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const mine = comment.authorId === abilities.selfId;
  const locked = Boolean(thread.lockedAt) && !abilities.canModerate;
  const canEdit = mine && abilities.canComment && !locked;
  const canDelete = (mine && abilities.canComment) || abilities.canModerate;
  const mentionsMe =
    abilities.selfId !== null &&
    comment.mentions.some((mention) => mention.id === abilities.selfId);

  const edit = useThreadMutation((api, draft: CommentDraft) =>
    api(`/api/comments/${comment.id}`, { method: "PATCH", body: draft })
  );
  const remove = useThreadMutation((api) =>
    api(`/api/comments/${comment.id}`, { method: "DELETE" })
  );

  return (
    <article
      className={cn(
        "group/comment hover:bg-foreground/5 relative grid grid-cols-[36px_1fr] items-start gap-x-3 rounded-lg px-3 py-2 motion-safe:transition-colors motion-safe:duration-75",
        mentionsMe &&
          "bg-amber-500/10 shadow-[inset_2px_0_0_var(--color-amber-500)] hover:bg-amber-500/15"
      )}
    >
      {mentionsMe ? <span className="sr-only">Mentions you.</span> : null}
      <CommunityAvatar
        name={comment.authorName}
        src={comment.authorAvatar}
        size={36}
      />
      <div className="grid min-w-0 gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="truncate text-sm font-semibold">
            {comment.authorName}
          </span>
          <time
            className="text-muted-foreground text-xs"
            dateTime={comment.createdAt}
            title={formatDateTime(comment.createdAt)}
          >
            {formatRelativeTime(comment.createdAt)}
          </time>
        </div>
        {editing ? (
          <CommentComposer
            initialBody={comment.body}
            initialMentions={comment.mentions}
            initialImages={comment.images}
            submitLabel="Save"
            autoFocus
            onCancel={() => setEditing(false)}
            onSubmit={async (draft) => {
              try {
                await edit.mutateAsync(draft);
                setEditing(false);
              } catch (error) {
                toastError(error);
              }
            }}
          />
        ) : (
          <div className="text-foreground text-sm leading-normal wrap-anywhere">
            <CommentBody
              body={comment.body}
              mentions={comment.mentions}
              selfId={abilities.selfId}
            />
            {comment.editedAt ? (
              <span className="text-muted-foreground ml-1 text-xs">
                (edited)
              </span>
            ) : null}
          </div>
        )}
        {!editing && comment.images.length > 0 ? (
          <CommentImages images={comment.images} />
        ) : null}
        {comment.reactions.length > 0 ? (
          <ReactionChips
            reactions={comment.reactions}
            canReact={abilities.canReact}
            onToggle={onReact}
          />
        ) : null}
      </div>

      {!editing && (canEdit || canDelete || abilities.canReact) ? (
        <div
          role="group"
          aria-label="Comment actions"
          className="bg-background absolute -top-4 right-3 z-10 hidden items-center gap-0.5 rounded-lg border p-0.5 shadow-sm group-focus-within/comment:flex group-hover/comment:flex"
        >
          {abilities.canReact ? (
            <>
              {(["👍", "❤️", "😂"] as const).map((emoji) => (
                <Button
                  key={emoji}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`React with ${emoji}`}
                  onClick={() => onReact(emoji)}
                >
                  <span aria-hidden className="text-base leading-none">
                    {emoji}
                  </span>
                </Button>
              ))}
            </>
          ) : null}
          {canEdit ? (
            <ActionIcon label="Edit" onClick={() => setEditing(true)}>
              <PencilIcon />
            </ActionIcon>
          ) : null}
          {canDelete ? (
            <ActionIcon
              label="Delete"
              destructive
              onClick={() => setConfirming(true)}
            >
              <Trash2Icon />
            </ActionIcon>
          ) : null}
        </div>
      ) : null}

      <ConfirmDeleteDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete comment?"
        description="This comment will be removed for everyone. This can't be undone."
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
        }}
      />
    </article>
  );
}

function ThreadActions({
  thread,
  abilities,
  onEdit,
  onDeleted,
}: {
  thread: ThreadDetailJson;
  abilities: Abilities;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const mine = thread.authorId === abilities.selfId;
  const canEdit = mine && abilities.canCreate;
  const canDelete = (mine && abilities.canCreate) || abilities.canModerate;

  const moderate = useThreadMutation(
    (api, body: { pinned?: boolean; locked?: boolean }) =>
      api(`/api/threads/${thread.id}/moderation`, { method: "PATCH", body })
  );
  const remove = useThreadMutation((api) =>
    api(`/api/threads/${thread.id}`, { method: "DELETE" })
  );

  if (!canEdit && !canDelete && !abilities.canModerate) return null;

  function run(body: { pinned?: boolean; locked?: boolean }) {
    moderate.mutate(body, { onError: toastError });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-sm" aria-label="Thread actions">
              <EllipsisIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-48">
          {canEdit ? (
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={onEdit}>
                <PencilIcon />
                Edit thread
              </DropdownMenuItem>
            </DropdownMenuGroup>
          ) : null}
          {abilities.canModerate ? (
            <>
              {canEdit ? <DropdownMenuSeparator /> : null}
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onClick={() => run({ pinned: !thread.pinnedAt })}
                >
                  {thread.pinnedAt ? <PinOffIcon /> : <PinIcon />}
                  {thread.pinnedAt ? "Unpin" : "Pin to top"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => run({ locked: !thread.lockedAt })}
                >
                  {thread.lockedAt ? <LockOpenIcon /> : <LockIcon />}
                  {thread.lockedAt ? "Unlock" : "Lock comments"}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          ) : null}
          {canDelete ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setConfirming(true)}
                >
                  <Trash2Icon />
                  Delete thread
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDeleteDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete thread?"
        description="The thread and all of its comments will be deleted for everyone. This can't be undone."
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
          onDeleted();
        }}
      />
    </>
  );
}

export function ThreadView({
  threadId,
  onBack,
}: {
  threadId: string;
  onBack: () => void;
}) {
  const query = useThread(threadId);
  const abilities = useAbilities();
  const [editing, setEditing] = useState(false);

  const react = useThreadMutation(
    (api, input: { emoji: ReactionEmoji; commentId?: string }) =>
      api("/api/reactions", {
        method: "POST",
        body: { threadId, ...input },
      })
  );
  const comment = useThreadMutation((api, draft: CommentDraft) =>
    api(`/api/threads/${threadId}/comments`, {
      method: "POST",
      body: draft,
    })
  );
  const edit = useThreadMutation((api, draft: ThreadDraft) =>
    api(`/api/threads/${threadId}`, { method: "PATCH", body: draft })
  );

  const back = (
    <Button variant="ghost" size="sm" className="self-start" onClick={onBack}>
      <ArrowLeftIcon data-icon="inline-start" />
      All threads
    </Button>
  );

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p role="alert" className="text-destructive text-sm">
          {query.error.message}
        </p>
      </div>
    );
  }

  const thread = query.data;
  const resolveImageUrl = (uploadId: string) => thread.images[uploadId];
  const locked = Boolean(thread.lockedAt);
  const canComment = abilities.canComment && (!locked || abilities.canModerate);

  return (
    <article className="flex flex-col gap-4">
      {back}

      {editing ? (
        <ThreadForm
          initial={{ title: thread.title, content: thread.content as Value }}
          images={thread.images}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={async (draft) => {
            await edit.mutateAsync(draft);
            setEditing(false);
          }}
        />
      ) : (
        <header className="flex flex-col gap-3">
          <div className="flex items-start gap-2">
            <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight break-words">
              {thread.title}
            </h1>
            <ThreadActions
              thread={thread}
              abilities={abilities}
              onEdit={() => setEditing(true)}
              onDeleted={onBack}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AuthorLine
              name={thread.authorName}
              avatar={thread.authorAvatar}
              createdAt={thread.createdAt}
              edited={Boolean(thread.editedAt)}
              size={24}
            />
            {thread.pinnedAt ? (
              <Badge variant="secondary">
                <PinIcon data-icon="inline-start" />
                Pinned
              </Badge>
            ) : null}
            {locked ? (
              <Badge variant="outline">
                <LockIcon data-icon="inline-start" />
                Locked
              </Badge>
            ) : null}
          </div>
          <MentionProvider selfId={abilities.selfId}>
            <ImageProvider resolveUrl={resolveImageUrl}>
              {/* Keyed on the edit time: Plate reads its value only on mount. */}
              <RichContentReadOnly
                key={thread.editedAt ?? thread.createdAt}
                value={thread.content as Value}
              />
            </ImageProvider>
          </MentionProvider>
          <ReactionChips
            reactions={thread.reactions}
            canReact={abilities.canReact}
            disabled={react.isPending}
            onToggle={(emoji) =>
              react.mutate({ emoji }, { onError: toastError })
            }
          />
        </header>
      )}

      <Separator />

      <section className="flex flex-col gap-3" aria-label="Comments">
        <h2 className="text-sm font-semibold">
          {thread.comments.length}{" "}
          {thread.comments.length === 1 ? "comment" : "comments"}
        </h2>
        {thread.comments.length > 0 ? (
          <div className="-mx-3 flex flex-col">
            {thread.comments.map((item) => (
              <CommentRow
                key={item.id}
                thread={thread}
                comment={item}
                abilities={abilities}
                onReact={(emoji) =>
                  react.mutate(
                    { emoji, commentId: item.id },
                    { onError: toastError }
                  )
                }
              />
            ))}
          </div>
        ) : null}

        {locked && !abilities.canModerate ? (
          <p className="bg-muted text-muted-foreground flex items-center gap-2 rounded-lg px-3 py-2 text-sm">
            <LockIcon className="size-4" />
            This thread is locked. New comments are turned off.
          </p>
        ) : canComment ? (
          <CommentComposer
            onSubmit={async (draft) => {
              try {
                await comment.mutateAsync(draft);
              } catch (error) {
                toastError(error);
                throw error;
              }
            }}
          />
        ) : null}
      </section>
    </article>
  );
}
