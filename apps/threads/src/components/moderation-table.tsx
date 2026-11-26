import { useState } from "react";

import { useInfiniteQuery } from "@tanstack/react-query";
import {
  EllipsisIcon,
  LockIcon,
  LockOpenIcon,
  MessagesSquareIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";

import { queryKeys, useApi, useThreadMutation } from "@/lib/queries";
import { formatDateTime, formatRelativeTime } from "@/lib/time";
import type { DashboardThreadJson } from "@/lib/types";

import { ConfirmDeleteDialog } from "./threads/confirm-delete-dialog";

type ThreadsResponse = {
  data: DashboardThreadJson[];
  channels: { id: string; name: string }[];
  nextOffset: number | null;
};

function RowActions({ thread }: { thread: DashboardThreadJson }) {
  const [confirming, setConfirming] = useState(false);
  const moderate = useThreadMutation(
    (api, body: { pinned?: boolean; locked?: boolean }) =>
      api(`/api/dashboard/threads/${thread.id}`, { method: "PATCH", body })
  );
  const remove = useThreadMutation((api) =>
    api(`/api/dashboard/threads/${thread.id}`, { method: "DELETE" })
  );
  const onError = (error: Error) => toast.error(error.message);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${thread.title}`}
            >
              <EllipsisIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuGroup>
            <DropdownMenuItem
              onClick={() =>
                moderate.mutate({ pinned: !thread.pinnedAt }, { onError })
              }
            >
              {thread.pinnedAt ? <PinOffIcon /> : <PinIcon />}
              {thread.pinnedAt ? "Unpin" : "Pin to top"}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                moderate.mutate({ locked: !thread.lockedAt }, { onError })
              }
            >
              {thread.lockedAt ? <LockOpenIcon /> : <LockIcon />}
              {thread.lockedAt ? "Unlock" : "Lock comments"}
            </DropdownMenuItem>
          </DropdownMenuGroup>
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
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDeleteDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete thread?"
        description={`“${thread.title}” and all of its comments will be deleted for everyone. This can't be undone.`}
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
        }}
      />
    </>
  );
}

/** Staff moderation across every channel the app is in. */
export function ModerationTable({ canManage }: { canManage: boolean }) {
  const api = useApi();
  const [channelId, setChannelId] = useState<string | null>(null);
  const query = useInfiniteQuery({
    queryKey: queryKeys.dashboardThreads(channelId),
    queryFn: ({ pageParam }) =>
      api<ThreadsResponse>(
        `/api/dashboard/threads?offset=${pageParam}${channelId ? `&channelId=${encodeURIComponent(channelId)}` : ""}`
      ),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
  });
  const threads = query.data?.pages.flatMap((page) => page.data) ?? [];
  const channels = query.data?.pages[0]?.channels ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>Threads</CardTitle>
          <CardDescription>
            Every thread in channels where the app is installed.
            {canManage
              ? null
              : " You need the “Moderate threads” permission to pin, lock or delete."}
          </CardDescription>
        </div>
        {channels.length > 1 ? (
          <select
            aria-label="Filter by channel"
            className="border-input bg-background h-8 rounded-lg border px-2 text-sm"
            value={channelId ?? ""}
            onChange={(event) => setChannelId(event.target.value || null)}
          >
            <option value="">All channels</option>
            {channels.map((channel) => (
              <option key={channel.id} value={channel.id}>
                #{channel.name}
              </option>
            ))}
          </select>
        ) : null}
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : query.isError ? (
          <p role="alert" className="text-destructive text-sm">
            {query.error.message}
          </p>
        ) : threads.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MessagesSquareIcon />
              </EmptyMedia>
              <EmptyTitle>No threads yet</EmptyTitle>
              <EmptyDescription>
                Threads members start appear here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Author</TableHead>
                  <TableHead className="text-right">Comments</TableHead>
                  <TableHead>Last activity</TableHead>
                  {canManage ? (
                    <TableHead className="w-10">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {threads.map((thread) => (
                  <TableRow key={thread.id}>
                    <TableCell className="max-w-80">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">
                          {thread.title}
                        </span>
                        {thread.pinnedAt ? (
                          <Badge variant="secondary">Pinned</Badge>
                        ) : null}
                        {thread.lockedAt ? (
                          <Badge variant="outline">Locked</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {thread.channelName ? `#${thread.channelName}` : "—"}
                    </TableCell>
                    <TableCell>{thread.authorName}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {thread.commentCount}
                    </TableCell>
                    <TableCell
                      className="text-muted-foreground"
                      title={formatDateTime(thread.lastActivityAt)}
                    >
                      {formatRelativeTime(thread.lastActivityAt)}
                    </TableCell>
                    {canManage ? (
                      <TableCell>
                        <RowActions thread={thread} />
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {query.hasNextPage ? (
          <Button
            variant="outline"
            className="mt-4"
            isPending={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            Load more
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
