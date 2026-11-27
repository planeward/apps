import { useState } from "react";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";

import type { ProgressReportJson } from "@/lib/types";
import { useViewerJson } from "@/lib/use-viewer-json";

/** The drop-off funnel and the members table for one channel's series. */
export function ProgressReport({ basePath }: { basePath: string }) {
  const [page, setPage] = useState(0);
  const result = useViewerJson<{ data: ProgressReportJson }>(
    `${basePath}/progress?page=${page}`
  );

  if (result.status === "loading") {
    return <Skeleton className="h-64 w-full" />;
  }
  if (result.status === "error") {
    return (
      <p role="alert" className="text-destructive text-sm">
        {result.error}
      </p>
    );
  }

  const report = result.data.data;
  const top = Math.max(1, ...report.funnel.map((row) => row.started));
  const pages = Math.max(1, Math.ceil(report.memberCount / report.pageSize));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Drop-off</CardTitle>
          <CardDescription>
            Who started and who watched each video, in order. Progress is
            reported by viewers’ browsers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {report.funnel.length === 0 ? (
            <p className="text-muted-foreground text-sm">No videos yet.</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {report.funnel.map((row, index) => (
                <li key={row.videoId} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate">
                      <span className="text-muted-foreground tabular-nums">
                        {index + 1}.
                      </span>{" "}
                      {row.title}
                    </span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {row.watched} watched · {row.started} started
                    </span>
                  </div>
                  <div
                    className="bg-muted relative h-2 overflow-hidden rounded-full"
                    aria-hidden
                  >
                    <div
                      className="bg-primary/30 absolute inset-y-0 left-0"
                      style={{ width: `${(row.started / top) * 100}%` }}
                    />
                    <div
                      className="bg-primary absolute inset-y-0 left-0"
                      style={{ width: `${(row.watched / top) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>
            {report.memberCount} viewers with progress, most recent first. Names
            are as they were when the viewer last watched.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {report.members.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nobody yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Watched</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last active</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.members.map((member) => (
                  <TableRow key={`${member.viewerKind}:${member.viewerId}`}>
                    <TableCell>
                      {member.name}
                      {member.viewerKind === "staff" ? (
                        <Badge variant="outline" className="ml-2">
                          Staff
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {member.watched} / {report.total}
                    </TableCell>
                    <TableCell>
                      {member.completedAt ? (
                        <Badge variant="secondary">
                          Completed{" "}
                          {new Date(member.completedAt).toLocaleDateString()}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-sm">
                          In progress
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(member.lastActiveAt).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {pages > 1 ? (
            <div className="flex items-center justify-end gap-2 text-sm">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span className="text-muted-foreground tabular-nums">
                Page {page + 1} of {pages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page + 1 >= pages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
