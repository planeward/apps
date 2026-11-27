import { useState } from "react";

import { ArrowLeftIcon, XIcon } from "lucide-react";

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
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";

import { todayUtc } from "@/lib/due";
import { useSharedProject, useSharedProjects } from "@/lib/queries";

import { ColorDot, ErrorText, ProgressBar } from "./bits";
import { ProjectHeader } from "./project-page";
import { StaticBoard } from "./static-board";
import { TaskList } from "./task-list";
import { TaskSheet } from "./task-sheet";

function OwnerName({ name, avatar }: { name: string; avatar: string | null }) {
  return (
    <span className="flex items-center gap-2">
      {avatar ? (
        <img src={avatar} alt="" className="size-6 rounded-full object-cover" />
      ) : (
        <span
          aria-hidden
          className="bg-muted flex size-6 items-center justify-center rounded-full text-xs font-medium"
        >
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="truncate">{name}</span>
    </span>
  );
}

/** Projects members shared with coaches: owner, name, progress, overdue, last updated. */
export function SharedProjectsCard({
  owner,
  onOwner,
  onOpen,
}: {
  owner: string | null;
  onOwner: (owner: string | null) => void;
  onOpen: (id: string) => void;
}) {
  const result = useSharedProjects(owner);
  const ownerName =
    owner && result.data?.[0]?.owner === owner
      ? result.data[0].ownerName
      : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Shared projects</CardTitle>
        <CardDescription>
          Active projects members chose to share with coaches. Read-only; other
          projects stay private.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {owner ? (
          <div>
            <Badge variant="secondary">
              {ownerName ?? "One owner"}
              <button
                type="button"
                aria-label="Show everyone"
                onClick={() => onOwner(null)}
              >
                <XIcon className="size-3" />
              </button>
            </Badge>
          </div>
        ) : null}
        {result.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : result.isError ? (
          <ErrorText error={result.error} />
        ) : result.data.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No shared projects yet. Members switch on Share with coaches in a
            project’s settings.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Owner</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead className="w-40">Progress</TableHead>
                  <TableHead>Overdue</TableHead>
                  <TableHead>Last updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.data.map((project) => (
                  <TableRow key={project.id}>
                    <TableCell className="max-w-48">
                      <button
                        type="button"
                        className="hover:underline"
                        onClick={() => onOwner(project.owner)}
                        title="Show only this owner's projects"
                      >
                        <OwnerName
                          name={project.ownerName}
                          avatar={project.ownerAvatar}
                        />
                      </button>
                    </TableCell>
                    <TableCell className="max-w-64">
                      <button
                        type="button"
                        className="flex items-center gap-2 font-medium hover:underline"
                        onClick={() => onOpen(project.id)}
                      >
                        <ColorDot color={project.color} />
                        <span className="truncate">{project.name}</span>
                      </button>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <ProgressBar
                          percent={project.stats.percent}
                          color={project.color}
                          label={`${project.name} progress`}
                        />
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {project.stats.percent}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {project.stats.overdue > 0 ? (
                        <Badge variant="red">{project.stats.overdue}</Badge>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(project.updatedAt).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** A shared project's board, read-only. */
export function SharedProjectView({
  projectId,
  onBack,
}: {
  projectId: string;
  onBack: () => void;
}) {
  const result = useSharedProject(projectId);
  const [view, setView] = useState<"board" | "list">("board");
  const [openId, setOpenId] = useState<string | null>(null);
  const today = todayUtc();

  const back = (
    <Button variant="ghost" size="sm" className="self-start" onClick={onBack}>
      <ArrowLeftIcon data-icon="inline-start" />
      Shared projects
    </Button>
  );

  if (result.isPending) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (result.isError) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <ErrorText error={result.error} />
      </div>
    );
  }

  const { project, statuses, tasks } = result.data;
  const openTask = tasks.find((task) => task.id === openId) ?? null;
  return (
    <div className="flex flex-col gap-4">
      {back}
      <p className="text-muted-foreground text-sm">
        <OwnerName name={project.ownerName} avatar={project.ownerAvatar} />
      </p>
      <ProjectHeader project={project} />
      <Tabs
        value={view}
        onValueChange={(value) => setView(value as "board" | "list")}
      >
        <TabsList>
          <TabsTrigger value="board">Board</TabsTrigger>
          <TabsTrigger value="list">List</TabsTrigger>
        </TabsList>
      </Tabs>
      {view === "board" ? (
        <StaticBoard
          statuses={statuses}
          tasks={tasks}
          today={today}
          onOpen={(task) => setOpenId(task.id)}
        />
      ) : (
        <TaskList
          statuses={statuses}
          tasks={tasks}
          today={today}
          onOpen={(task) => setOpenId(task.id)}
        />
      )}
      <TaskSheet
        task={openTask}
        statuses={statuses}
        onClose={() => setOpenId(null)}
      />
    </div>
  );
}
