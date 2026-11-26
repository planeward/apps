import { useState } from "react";

import { LockIcon, MessageSquareIcon, PinIcon, PlusIcon } from "lucide-react";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";

import { CommunityAvatar } from "@/components/community-avatar";
import { useThreadList, type ThreadSort } from "@/lib/queries";
import { formatDateTime, formatRelativeTime } from "@/lib/time";
import type { ThreadSummaryJson } from "@/lib/types";

function ThreadRow({
  thread,
  onOpen,
}: {
  thread: ThreadSummaryJson;
  onOpen: () => void;
}) {
  const reactionCount = thread.reactions.reduce((n, r) => n + r.count, 0);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="bg-card hover:bg-muted/40 focus-visible:ring-ring flex w-full flex-col gap-2 rounded-xl border p-4 text-left transition-colors outline-none focus-visible:ring-2"
      >
        <div className="flex min-w-0 items-start gap-2">
          <strong className="min-w-0 flex-1 text-base font-semibold break-words">
            {thread.title}
          </strong>
          {thread.pinnedAt ? (
            <Badge variant="secondary">
              <PinIcon data-icon="inline-start" />
              Pinned
            </Badge>
          ) : null}
          {thread.lockedAt ? (
            <Badge variant="outline">
              <LockIcon data-icon="inline-start" />
              Locked
            </Badge>
          ) : null}
        </div>
        {thread.contentText ? (
          <p className="text-muted-foreground line-clamp-2 text-[0.8125rem]">
            {thread.contentText}
          </p>
        ) : null}
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="text-foreground flex items-center gap-1.5 font-medium">
            <CommunityAvatar
              name={thread.authorName}
              src={thread.authorAvatar}
              size={20}
            />
            {thread.authorName}
          </span>
          <span className="flex items-center gap-1 tabular-nums">
            <MessageSquareIcon className="size-3.5" />
            {thread.commentCount}{" "}
            {thread.commentCount === 1 ? "comment" : "comments"}
          </span>
          {reactionCount > 0 ? (
            <span className="tabular-nums">
              {thread.reactions
                .slice(0, 3)
                .map((r) => r.emoji)
                .join("")}{" "}
              {reactionCount}
            </span>
          ) : null}
          <time
            dateTime={thread.lastActivityAt}
            title={formatDateTime(thread.lastActivityAt)}
          >
            Active {formatRelativeTime(thread.lastActivityAt)}
          </time>
        </div>
      </button>
    </li>
  );
}

export function ThreadList({
  canCreate,
  onOpen,
  onNew,
}: {
  canCreate: boolean;
  onOpen: (threadId: string) => void;
  onNew: () => void;
}) {
  const [sort, setSort] = useState<ThreadSort>("latest");
  const query = useThreadList(sort);
  const threads = query.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Threads</h1>
          <p className="text-muted-foreground text-sm">
            Start a conversation or join one.
          </p>
        </div>
        {canCreate ? (
          <Button onClick={onNew}>
            <PlusIcon data-icon="inline-start" />
            New thread
          </Button>
        ) : null}
      </header>

      <Tabs
        value={sort}
        onValueChange={(value) => setSort(value as ThreadSort)}
      >
        <TabsList>
          <TabsTrigger value="latest">Latest</TabsTrigger>
          <TabsTrigger value="top">Top</TabsTrigger>
        </TabsList>
      </Tabs>

      {query.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      ) : query.isError ? (
        <p role="alert" className="text-destructive text-sm">
          {query.error.message}
        </p>
      ) : threads.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageSquareIcon />
            </EmptyMedia>
            <EmptyTitle>No threads yet</EmptyTitle>
            <EmptyDescription>
              {canCreate
                ? "Start the first conversation in this channel."
                : "Nobody has started a thread here yet."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {threads.map((thread) => (
            <ThreadRow
              key={thread.id}
              thread={thread}
              onOpen={() => onOpen(thread.id)}
            />
          ))}
        </ul>
      )}

      {query.hasNextPage ? (
        <Button
          variant="outline"
          className="self-center"
          isPending={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Load more
        </Button>
      ) : null}
    </section>
  );
}
