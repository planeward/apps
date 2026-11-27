import { useState } from "react";

import {
  ChartBarIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  EllipsisIcon,
  LockIcon,
  LockOpenIcon,
  MegaphoneIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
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

import {
  useDashboardChannels,
  useDashboardPolls,
  usePollMutation,
} from "@/lib/queries";
import { formatDateTime, formatRelativeTime } from "@/lib/time";
import type {
  AnnounceTargetJson,
  AppChannelJson,
  DashboardPollJson,
} from "@/lib/types";

import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { pickRule, timingText } from "../polls/poll-card";
import { PollComposer, type PollDraft } from "../polls/poll-composer";
import { PollResults } from "../polls/poll-results";
import { AnnounceDialog } from "./announce-dialog";

const onError = (error: Error) => toast.error(error.message);

function RowActions({
  poll,
  canManage,
  canAnnounce,
  onAnnounce,
}: {
  poll: DashboardPollJson;
  canManage: boolean;
  canAnnounce: boolean;
  onAnnounce: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const patch = usePollMutation(
    (api, body: { closed?: boolean; pinned?: boolean }) =>
      api(`/api/dashboard/polls/${poll.id}`, { method: "PATCH", body })
  );
  const remove = usePollMutation((api) =>
    api(`/api/dashboard/polls/${poll.id}`, { method: "DELETE" })
  );

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${poll.question}`}
            >
              <EllipsisIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-48">
          {canAnnounce ? (
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={onAnnounce}>
                <MegaphoneIcon />
                Announce
              </DropdownMenuItem>
            </DropdownMenuGroup>
          ) : null}
          {canAnnounce && canManage ? <DropdownMenuSeparator /> : null}
          {canManage ? (
            <>
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onClick={() =>
                    patch.mutate({ pinned: !poll.pinnedAt }, { onError })
                  }
                >
                  {poll.pinnedAt ? <PinOffIcon /> : <PinIcon />}
                  {poll.pinnedAt ? "Unpin" : "Pin to top"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    patch.mutate({ closed: poll.state === "open" }, { onError })
                  }
                >
                  {poll.state === "open" ? <LockIcon /> : <LockOpenIcon />}
                  {poll.state === "open" ? "Close poll" : "Reopen poll"}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setConfirming(true)}
                >
                  <Trash2Icon />
                  Delete poll
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDeleteDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete poll?"
        description={`“${poll.question}” and all of its votes will be deleted for everyone. This can't be undone.`}
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
        }}
      />
    </>
  );
}

function PollRow({
  poll,
  canManage,
  canAnnounce,
  onAnnounce,
}: {
  poll: DashboardPollJson;
  canManage: boolean;
  canAnnounce: boolean;
  onAnnounce: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const timing = timingText(poll);
  const columns = canManage || canAnnounce ? 6 : 5;

  return (
    <>
      <TableRow>
        <TableCell className="max-w-96">
          <button
            type="button"
            className="flex max-w-full items-center gap-2 text-left"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? (
              <ChevronDownIcon className="text-muted-foreground size-4 shrink-0" />
            ) : (
              <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" />
            )}
            <span className="truncate font-medium">{poll.question}</span>
            {poll.pinnedAt ? <Badge variant="secondary">Pinned</Badge> : null}
          </button>
        </TableCell>
        <TableCell className="text-muted-foreground">
          {poll.channelName ? `#${poll.channelName}` : "—"}
        </TableCell>
        <TableCell>
          <Badge variant={poll.state === "open" ? "green" : "outline"}>
            {poll.state === "open" ? "Open" : "Closed"}
          </Badge>
        </TableCell>
        <TableCell className="text-right tabular-nums">
          {poll.voterCount ?? "—"}
        </TableCell>
        <TableCell
          className="text-muted-foreground"
          title={formatDateTime(poll.createdAt)}
        >
          {formatRelativeTime(poll.createdAt)}
        </TableCell>
        {canManage || canAnnounce ? (
          <TableCell>
            <RowActions
              poll={poll}
              canManage={canManage}
              canAnnounce={canAnnounce}
              onAnnounce={onAnnounce}
            />
          </TableCell>
        ) : null}
      </TableRow>
      {expanded ? (
        <TableRow className="hover:bg-transparent">
          <TableCell
            colSpan={columns}
            className="bg-muted/30 whitespace-normal"
          >
            <div className="flex max-w-xl flex-col gap-3 py-2 pl-6">
              <p className="text-muted-foreground text-xs">
                By {poll.creatorName} · {pickRule(poll)}
                {poll.anonymous ? " · Anonymous" : ""}
                {timing ? ` · ${timing}` : ""}
              </p>
              <PollResults poll={poll} />
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

/** Staff: every poll in the app's channels, with tallies and actions. */
export function PollsTable({
  canManage,
  canAnnounce,
}: {
  canManage: boolean;
  canAnnounce: boolean;
}) {
  const [channelId, setChannelId] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [announcing, setAnnouncing] = useState<DashboardPollJson | null>(null);
  const channelsQuery = useDashboardChannels();
  const query = useDashboardPolls(channelId);
  const create = usePollMutation(
    (api, draft: PollDraft & { channelId?: string }) =>
      api("/api/dashboard/polls", { method: "POST", body: draft })
  );

  const polls = query.data?.pages.flatMap((page) => page.data) ?? [];
  const appChannels: AppChannelJson[] = channelsQuery.data?.appChannels ?? [];
  const targets: AnnounceTargetJson[] = channelsQuery.data?.targets ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>Polls</CardTitle>
          <CardDescription>
            Every poll in channels where the app is installed.
            {canManage
              ? null
              : " You need the “Manage polls” permission to create, close or delete."}
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {appChannels.length > 1 ? (
            <select
              aria-label="Filter by channel"
              className="border-input bg-background dark:bg-input/30 h-8 rounded-lg border px-2 text-sm"
              value={channelId ?? ""}
              onChange={(event) => setChannelId(event.target.value || null)}
            >
              <option value="">All channels</option>
              {appChannels.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.name ? `#${channel.name}` : channel.id} (
                  {channel.polls})
                </option>
              ))}
            </select>
          ) : null}
          {canManage ? (
            <Button
              onClick={() => setComposing(true)}
              disabled={appChannels.length === 0}
              title={
                appChannels.length === 0
                  ? "Add the app to a channel first."
                  : undefined
              }
            >
              <PlusIcon />
              New poll
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : query.isError ? (
          <p role="alert" className="text-destructive text-sm">
            {query.error.message}
          </p>
        ) : polls.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ChartBarIcon />
              </EmptyMedia>
              <EmptyTitle>No polls yet</EmptyTitle>
              <EmptyDescription>
                {appChannels.length === 0
                  ? "Add the app to a community channel to start polling."
                  : "Polls started here or in the community appear here."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Question</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Voters</TableHead>
                  <TableHead>Created</TableHead>
                  {canManage || canAnnounce ? (
                    <TableHead className="w-10">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {polls.map((poll) => (
                  <PollRow
                    key={poll.id}
                    poll={poll}
                    canManage={canManage}
                    canAnnounce={canAnnounce}
                    onAnnounce={() => setAnnouncing(poll)}
                  />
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
      {canManage ? (
        <PollComposer
          open={composing}
          onOpenChange={setComposing}
          channels={appChannels}
          onSubmit={async (draft) => {
            await create.mutateAsync(draft);
            toast.success("Poll created");
          }}
        />
      ) : null}
      {announcing ? (
        <AnnounceDialog
          poll={announcing}
          targets={targets}
          listError={channelsQuery.data?.listError ?? null}
          open
          onOpenChange={(open) => {
            if (!open) setAnnouncing(null);
          }}
        />
      ) : null}
    </Card>
  );
}
