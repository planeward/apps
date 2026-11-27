import { useState } from "react";

import { ArrowLeftIcon, PlusIcon, UsersIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";

import { sortStatuses } from "@/lib/board-state";
import { todayUtc } from "@/lib/due";
import {
  errorMessage,
  useCreateTask,
  useDeleteTask,
  useProject,
  useStatuses,
  useTasks,
  useUpdateTask,
} from "@/lib/queries";
import {
  MAX_TASKS_PER_PROJECT,
  taskTitleSchema,
  type UpdateTaskInput,
} from "@/lib/task-input";
import type { ProjectJson, StatusJson, TaskJson } from "@/lib/types";

import { ColorDot, ErrorText, ProgressBar } from "./bits";
import { ConfirmDialog } from "./confirm-dialog";
import { KanbanBoard } from "./kanban-board";
import { ProjectSettingsMenu } from "./project-settings-menu";
import { StaticBoard } from "./static-board";
import { TaskList } from "./task-list";
import { TaskSheet } from "./task-sheet";

type View = "board" | "list";

export function ProjectHeader({
  project,
  actions,
}: {
  project: ProjectJson;
  actions?: React.ReactNode;
}) {
  const { stats } = project;
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <ColorDot color={project.color} className="size-3" />
            <span className="break-words">{project.name}</span>
          </h1>
          {project.description ? (
            <p className="text-muted-foreground text-sm whitespace-pre-line">
              {project.description}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-1.5">
            {project.archivedAt ? <Badge variant="gray">Archived</Badge> : null}
            {project.sharedWithStaff ? (
              <Badge variant="purple">
                <UsersIcon data-icon="inline-start" />
                Shared with coaches
              </Badge>
            ) : null}
            {stats.overdue > 0 ? (
              <Badge variant="red">{stats.overdue} overdue</Badge>
            ) : null}
          </div>
        </div>
        {actions}
      </div>
      <div className="flex items-center gap-3">
        <ProgressBar
          percent={stats.percent}
          color={project.color}
          label={`${project.name} progress`}
        />
        <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
          {stats.done} of {stats.total} done · {stats.percent}%
        </span>
      </div>
    </header>
  );
}

/** Adds a task to the first column. */
function AddTask({
  projectId,
  firstColumn,
}: {
  projectId: string;
  firstColumn: StatusJson | undefined;
}) {
  const create = useCreateTask(projectId);
  const [title, setTitle] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = taskTitleSchema.safeParse(title);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Give the task a title.");
      return;
    }
    create.mutate(
      { title: parsed.data, statusId: firstColumn?.id },
      {
        onSuccess: () => setTitle(""),
        onError: (error) => toast.error(errorMessage(error)),
      }
    );
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <Input
        value={title}
        maxLength={200}
        placeholder={
          firstColumn ? `Add a task to ${firstColumn.name}` : "Add a task"
        }
        aria-label="New task title"
        onChange={(event) => setTitle(event.target.value)}
      />
      <Button type="submit" isPending={create.isPending}>
        <PlusIcon data-icon="inline-start" />
        Add
      </Button>
    </form>
  );
}

/** One of the viewer's projects: Board and List views, task sheet, settings. */
export function ProjectPage({
  projectId,
  canUse,
  onBack,
}: {
  projectId: string;
  canUse: boolean;
  onBack: () => void;
}) {
  const project = useProject(projectId);
  const statuses = useStatuses(projectId);
  const tasks = useTasks(projectId);
  const update = useUpdateTask(projectId);
  const remove = useDeleteTask(projectId);
  const [view, setView] = useState<View>("board");
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TaskJson | null>(null);
  const today = todayUtc();

  const back = (
    <Button variant="ghost" size="sm" className="self-start" onClick={onBack}>
      <ArrowLeftIcon data-icon="inline-start" />
      Projects
    </Button>
  );

  if (project.isPending || statuses.isPending || tasks.isPending) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (project.isError || statuses.isError || tasks.isError) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <ErrorText error={project.error ?? statuses.error ?? tasks.error} />
      </div>
    );
  }

  const editable = canUse && !project.data.archivedAt;
  const ordered = sortStatuses(statuses.data);
  const openTask = tasks.data.find((task) => task.id === openId) ?? null;
  const firstDone = ordered.find((status) => status.type === "DONE");
  const firstOpen =
    ordered.find((status) => status.type === "TODO") ??
    ordered.find((status) => status.type !== "DONE");

  function move(taskId: string, input: UpdateTaskInput) {
    update.mutate(
      { ...input, id: taskId },
      { onError: (error) => toast.error(errorMessage(error)) }
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {back}
      <ProjectHeader
        project={project.data}
        actions={
          canUse ? (
            <ProjectSettingsMenu
              project={project.data}
              statuses={statuses.data}
              tasks={tasks.data}
              onDeleted={onBack}
            />
          ) : null
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={view} onValueChange={(value) => setView(value as View)}>
          <TabsList>
            <TabsTrigger value="board">Board</TabsTrigger>
            <TabsTrigger value="list">List</TabsTrigger>
          </TabsList>
        </Tabs>
        {editable && tasks.data.length < MAX_TASKS_PER_PROJECT ? (
          <div className="w-full sm:w-80">
            <AddTask projectId={projectId} firstColumn={ordered[0]} />
          </div>
        ) : null}
      </div>

      {!editable ? (
        <p className="text-muted-foreground text-sm">
          {project.data.archivedAt
            ? "This project is archived. Unarchive it from Settings to change it."
            : "You can view this board, but you don't have permission to change it."}
        </p>
      ) : null}

      {tasks.data.length === 0 && view === "list" ? (
        <p className="text-muted-foreground text-sm">No tasks yet.</p>
      ) : view === "list" ? (
        <TaskList
          statuses={statuses.data}
          tasks={tasks.data}
          today={today}
          onOpen={(task) => setOpenId(task.id)}
          onToggleDone={
            editable
              ? (task, done) => {
                  const target = done ? firstDone : firstOpen;
                  if (!target) {
                    toast.error(
                      done
                        ? "Add a Done-type column first, in Settings › Columns."
                        : "Add a To do or In progress column first."
                    );
                    return;
                  }
                  move(task.id, { statusId: target.id });
                }
              : undefined
          }
        />
      ) : editable ? (
        <KanbanBoard
          statuses={statuses.data}
          tasks={tasks.data}
          today={today}
          onMove={move}
          onOpen={(task) => setOpenId(task.id)}
          onDelete={setDeleting}
        />
      ) : (
        <StaticBoard
          statuses={statuses.data}
          tasks={tasks.data}
          today={today}
          onOpen={(task) => setOpenId(task.id)}
        />
      )}

      <TaskSheet
        task={openTask}
        statuses={statuses.data}
        onClose={() => setOpenId(null)}
        onSave={
          editable
            ? (input) =>
                update
                  .mutateAsync({ ...input, id: openTask!.id })
                  .then(() => {})
            : undefined
        }
        onDelete={
          editable
            ? () => {
                setDeleting(openTask);
                setOpenId(null);
              }
            : undefined
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this task?"
        description={`“${deleting?.title ?? ""}” will be deleted. This can't be undone.`}
        confirmLabel="Delete task"
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting.id);
        }}
      />
    </div>
  );
}
