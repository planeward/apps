import { useState } from "react";

import { KeyRoundIcon } from "lucide-react";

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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";

import type { CodeFilter } from "@/lib/codes";
import { useCodeList } from "@/lib/queries";
import type { AccessCodeRowJson, ChannelSummaryJson } from "@/lib/types";
import { useDebounced } from "@/lib/use-debounced";

import { CodeImportForm } from "./code-import-form";
import { CodeRowActions } from "./code-row-actions";
import { PoolBanner } from "./pool-banner";

const FILTERS: { value: CodeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "available", label: "Available" },
  { value: "claimed", label: "Claimed" },
  { value: "lapsed", label: "Lapsed" },
  { value: "revoked", label: "Turned off" },
];

function StatusBadge({ code }: { code: AccessCodeRowJson }) {
  if (code.lapsed) return <Badge variant="orange">Lapsed</Badge>;
  switch (code.status) {
    case "available":
      return <Badge variant="secondary">Available</Badge>;
    case "claimed":
      return <Badge variant="green">Claimed</Badge>;
    case "revoked":
      return <Badge variant="red">Turned off</Badge>;
  }
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col">
      <span className="text-2xl font-semibold tabular-nums">
        {value.toLocaleString()}
      </span>
      <span className="text-muted-foreground text-sm">{label}</span>
    </div>
  );
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleDateString() : "—";
}

/** A channel's access-code pool: counts, import, holders and row actions. */
export function CodePoolCard({ channel }: { channel: ChannelSummaryJson }) {
  const [filter, setFilter] = useState<CodeFilter>("all");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search.trim(), 300);
  const query = useCodeList(channel.channelId, filter, debouncedSearch);
  const codes = query.data?.pages.flatMap((page) => page.data) ?? [];
  const pool = query.data?.pages[0]?.pool ?? channel.pool;
  const { counts } = channel;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Access codes</CardTitle>
        <CardDescription>
          {channel.config?.codesEnabled
            ? "Each member claims one code from this pool and sees it in the channel."
            : "Codes are off for this channel; turn on “Hand out access codes” above to show them to members. You can still load the pool."}{" "}
          This app hands codes out; the tool you link to checks them.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-wrap gap-8">
          <Count label="Available" value={counts.available} />
          <Count label="Claimed" value={counts.claimed - counts.lapsed} />
          <Count label="Lapsed" value={counts.lapsed} />
          <Count label="Turned off" value={counts.revoked} />
        </div>
        {channel.config?.codesEnabled ? <PoolBanner pool={pool} /> : null}

        <CodeImportForm channelId={channel.channelId} />

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              value={filter}
              onValueChange={(value) => setFilter(value as CodeFilter)}
            >
              <TabsList>
                {FILTERS.map((entry) => (
                  <TabsTrigger key={entry.value} value={entry.value}>
                    {entry.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <Input
              type="search"
              aria-label="Search codes or holders"
              placeholder="Search code or holder"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-56"
            />
          </div>

          {query.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : query.isError ? (
            <p role="alert" className="text-destructive text-sm">
              {query.error.message}
            </p>
          ) : codes.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <KeyRoundIcon />
                </EmptyMedia>
                <EmptyTitle>No codes</EmptyTitle>
                <EmptyDescription>
                  {filter === "all" && !debouncedSearch
                    ? "Import a batch of codes to start the pool."
                    : "Nothing matches this filter."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Holder</TableHead>
                    <TableHead>Claimed</TableHead>
                    <TableHead className="w-10">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {codes.map((code) => (
                    <TableRow key={code.id}>
                      <TableCell className="font-mono">
                        {code.codeMasked}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <StatusBadge code={code} />
                          {code.revokedReason ? (
                            <span
                              className="text-muted-foreground max-w-40 truncate text-xs"
                              title={code.revokedReason}
                            >
                              {code.revokedReason}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        {code.memberName ? (
                          <div className="flex items-center gap-2">
                            <span className="truncate">{code.memberName}</span>
                            {code.holderKind === "staff" ? (
                              <Badge variant="outline">Staff</Badge>
                            ) : null}
                            {code.assignedBy ? (
                              <Badge variant="outline">Assigned</Badge>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(code.claimedAt)}
                      </TableCell>
                      <TableCell>
                        <CodeRowActions
                          channelId={channel.channelId}
                          code={code}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {query.hasNextPage ? (
            <Button
              variant="outline"
              className="self-start"
              isPending={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Load more
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
