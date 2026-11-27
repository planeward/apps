import { useEffect, useState } from "react";

import { SearchIcon } from "lucide-react";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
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
import { cn } from "@repo/ui/lib/utils";

import { formatNumber } from "@/lib/format";
import { levelColor } from "@/lib/levels/ladder";
import { useDashboardMembers } from "@/lib/queries";
import type { DashboardMemberJson } from "@/lib/types";

import { AdjustDialog } from "./adjust-dialog";

function useDebounced(value: string, ms: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/** Community members with their XP and level; Adjust needs `xp.adjust`. */
export function MembersTable({ canAdjust }: { canAdjust: boolean }) {
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const query = useDebounced(search.trim(), 300);
  const result = useDashboardMembers(query, offset);
  const [adjusting, setAdjusting] = useState<DashboardMemberJson | null>(null);

  useEffect(() => setOffset(0), [query]);

  const page = result.data;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>Members</CardTitle>
          <CardDescription>
            {page
              ? `${formatNumber(page.total)} in the community.`
              : "From the Planeward API, with XP from this app."}
          </CardDescription>
        </div>
        <div className="relative w-full sm:w-64">
          <SearchIcon
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            aria-label="Search members"
            placeholder="Search members"
            className="pl-8"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {result.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : result.isError ? (
          <p role="alert" className="text-destructive text-sm">
            {result.error.message}
          </p>
        ) : !page || page.rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {query ? "No members match." : "No members yet."}
          </p>
        ) : (
          <>
            <Table className={cn(result.isPlaceholderData && "opacity-60")}>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Level</TableHead>
                  <TableHead className="text-right">XP</TableHead>
                  <TableHead>Status</TableHead>
                  {canAdjust ? (
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.rows.map((member) => (
                  <TableRow key={member.memberId}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{member.name}</span>
                        {member.username ? (
                          <span className="text-muted-foreground text-xs">
                            @{member.username}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1.5">
                        <span
                          aria-hidden
                          className="size-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: levelColor(member.level),
                          }}
                        />
                        {member.level} · {member.levelName}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(member.xp)}
                    </TableCell>
                    <TableCell>
                      {member.hidden ? (
                        <Badge variant="outline">Hidden</Badge>
                      ) : (
                        <Badge
                          variant={
                            member.status === "ACTIVE" ? "secondary" : "outline"
                          }
                        >
                          {member.status.toLowerCase()}
                        </Badge>
                      )}
                    </TableCell>
                    {canAdjust ? (
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setAdjusting(member)}
                        >
                          Adjust
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground tabular-nums">
                {formatNumber(page.offset + 1)}–
                {formatNumber(page.offset + page.rows.length)} of{" "}
                {formatNumber(page.total)}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - page.limit))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page.offset + page.rows.length >= page.total}
                  onClick={() => setOffset(offset + page.limit)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
      <AdjustDialog
        member={adjusting}
        onOpenChange={(open) => {
          if (!open) setAdjusting(null);
        }}
      />
    </Card>
  );
}
