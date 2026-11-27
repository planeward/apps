import { useState } from "react";

import { CalendarCheckIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@repo/ui/components/badge";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";

import { formatDate, PRIORITY_BADGE, PRIORITY_LABEL } from "@/lib/display";
import type { DueRange } from "@/lib/due";
import { errorMessage, useMyTasks, useUpdateAnyTask } from "@/lib/queries";

import { ColorDot, ErrorText, StatusTypeIcon } from "./bits";

const RANGE_LABEL: Record<DueRange, string> = {
  overdue: "Overdue",
  today: "Today",
  week: "This week",
};

const EMPTY_TEXT: Record<DueRange, string> = {
  overdue: "Nothing overdue. Nice.",
  today: "Nothing due today.",
  week: "Nothing due in the next 7 days.",
};

/** Open tasks across the viewer's active projects, by due date (UTC). */
export function MyTasks({
  canUse,
  onOpenProject,
}: {
  canUse: boolean;
  onOpenProject: (id: string) => void;
}) {
  const [range, setRange] = useState<DueRange>("today");
  const tasks = useMyTasks(range);
  const update = useUpdateAnyTask();

  return (
    <section className="flex flex-col gap-4">
      <Tabs
        value={range}
        onValueChange={(value) => setRange(value as DueRange)}
      >
        <TabsList>
          {(Object.keys(RANGE_LABEL) as DueRange[]).map((key) => (
            <TabsTrigger key={key} value={key}>
              {RANGE_LABEL[key]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {tasks.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : tasks.isError ? (
        <ErrorText error={tasks.error} />
      ) : tasks.data.data.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarCheckIcon />
            </EmptyMedia>
            <EmptyTitle>{EMPTY_TEXT[range]}</EmptyTitle>
            <EmptyDescription>
              Tasks with a due date in your active projects show up here. Dates
              follow UTC.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="divide-y rounded-xl border">
          {tasks.data.data.map((task) => (
            <li key={task.id} className="flex items-start gap-3 p-3">
              <Checkbox
                className="mt-0.5"
                checked={false}
                disabled={!canUse || !task.doneStatusId || update.isPending}
                aria-label={`Mark ${task.title} done`}
                title={
                  task.doneStatusId
                    ? undefined
                    : "This project has no Done-type column."
                }
                onCheckedChange={(checked) => {
                  if (!checked || !task.doneStatusId) return;
                  update.mutate(
                    {
                      id: task.id,
                      projectId: task.projectId,
                      statusId: task.doneStatusId,
                    },
                    {
                      onSuccess: () => toast.success("Marked done."),
                      onError: (error) => toast.error(errorMessage(error)),
                    }
                  );
                }}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-sm font-medium break-words">
                  {task.title}
                </span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenProject(task.projectId)}
                    className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 hover:underline"
                  >
                    <ColorDot color={task.projectColor} />
                    {task.projectName}
                  </button>
                  <span className="text-muted-foreground flex items-center gap-1">
                    · {task.statusName}
                    <StatusTypeIcon type={task.statusType} />
                  </span>
                  {task.priority !== "NO_PRIORITY" ? (
                    <Badge variant={PRIORITY_BADGE[task.priority]}>
                      {PRIORITY_LABEL[task.priority]}
                    </Badge>
                  ) : null}
                </span>
              </div>
              {task.dueDate ? (
                <Badge variant={range === "overdue" ? "red" : "outline"}>
                  {range === "today" ? "Today" : formatDate(task.dueDate)}
                </Badge>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
