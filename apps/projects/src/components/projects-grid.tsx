import { useState } from "react";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import {
  FolderKanbanIcon,
  GripVerticalIcon,
  PlusIcon,
  UsersIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { cn } from "@repo/ui/lib/utils";

import {
  errorMessage,
  useCreateProject,
  useProjects,
  useReorderProjects,
  type ProjectListKind,
} from "@/lib/queries";
import { MAX_ACTIVE_PROJECTS } from "@/lib/task-input";
import type { ProjectJson } from "@/lib/types";

import { ColorDot, ErrorText, ProgressBar } from "./bits";
import { ProjectFormDialog } from "./project-form-dialog";

export function ProjectCardBody({ project }: { project: ProjectJson }) {
  const { stats } = project;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center gap-2 font-medium">
          <ColorDot color={project.color} />
          <span className="truncate">{project.name}</span>
        </span>
        {project.description ? (
          <span className="text-muted-foreground line-clamp-2 text-sm">
            {project.description}
          </span>
        ) : null}
      </div>
      <div className="mt-auto flex flex-col gap-1.5">
        <ProgressBar
          percent={stats.percent}
          color={project.color}
          label={`${project.name} progress`}
        />
        <span className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground tabular-nums">
            {stats.done}/{stats.total} done · {stats.percent}%
          </span>
          {stats.overdue > 0 ? (
            <Badge variant="red">{stats.overdue} overdue</Badge>
          ) : null}
          {project.sharedWithStaff ? (
            <Badge variant="purple">
              <UsersIcon data-icon="inline-start" />
              Shared
            </Badge>
          ) : null}
        </span>
      </div>
    </div>
  );
}

const cardClass =
  "bg-card ring-foreground/10 flex h-full min-h-36 gap-2 overflow-hidden rounded-xl p-3 ring-1";

function ProjectCard({
  project,
  sortable,
  onOpen,
}: {
  project: ProjectJson;
  sortable: boolean;
  onOpen: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: project.id, disabled: !sortable });

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: transform
          ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)`
          : undefined,
        transition,
      }}
      className={cn(isDragging && "z-10 opacity-60")}
    >
      <div className={cardClass}>
        {sortable ? (
          <button
            ref={setActivatorNodeRef}
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${project.name}`}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -ml-1 cursor-grab touch-none self-start rounded p-1 outline-none focus-visible:ring-[3px] active:cursor-grabbing"
          >
            <GripVerticalIcon className="size-4" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onOpen}
          className="focus-visible:ring-ring/50 flex min-w-0 flex-1 rounded text-left outline-none focus-visible:ring-[3px]"
        >
          <ProjectCardBody project={project} />
        </button>
      </div>
    </li>
  );
}

/** The viewer's projects: active (drag to reorder) or archived. */
export function ProjectsGrid({
  canUse,
  onOpen,
}: {
  canUse: boolean;
  onOpen: (id: string) => void;
}) {
  const [status, setStatus] = useState<ProjectListKind>("active");
  const [creating, setCreating] = useState(false);
  const projects = useProjects(status);
  const create = useCreateProject();
  const reorder = useReorderProjects();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const list = projects.data ?? [];
  const atLimit = status === "active" && list.length >= MAX_ACTIVE_PROJECTS;
  const sortable = canUse && status === "active" && list.length > 1;

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const ids = list.map((project) => project.id);
    const next = arrayMove(
      ids,
      ids.indexOf(String(active.id)),
      ids.indexOf(String(over.id))
    );
    reorder.mutate(next, {
      onError: (error) => toast.error(errorMessage(error)),
    });
  }

  const titleOf = (id: string | number) =>
    list.find((project) => project.id === String(id))?.name ?? "project";

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={status}
          onValueChange={(value) => setStatus(value as ProjectListKind)}
        >
          <TabsList>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="archived">Archived</TabsTrigger>
          </TabsList>
        </Tabs>
        {canUse ? (
          <Button
            onClick={() => setCreating(true)}
            disabled={atLimit}
            title={
              atLimit
                ? `You can have up to ${MAX_ACTIVE_PROJECTS} active projects.`
                : undefined
            }
          >
            <PlusIcon data-icon="inline-start" />
            New project
          </Button>
        ) : null}
      </div>

      {projects.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : projects.isError ? (
        <ErrorText error={projects.error} />
      ) : list.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderKanbanIcon />
            </EmptyMedia>
            <EmptyTitle>
              {status === "active" ? "No projects yet" : "Nothing archived"}
            </EmptyTitle>
            <EmptyDescription>
              {status === "active"
                ? "Track a goal, a launch or client work on its own board. Only you can see it."
                : "Archived projects show up here, ready to restore."}
            </EmptyDescription>
          </EmptyHeader>
          {status === "active" && canUse ? (
            <EmptyContent>
              <Button onClick={() => setCreating(true)}>
                <PlusIcon data-icon="inline-start" />
                New project
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          accessibility={{
            announcements: {
              onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
              onDragOver: ({ active, over }) =>
                over
                  ? `${titleOf(active.id)} is over ${titleOf(over.id)}.`
                  : `${titleOf(active.id)} is not over a project.`,
              onDragEnd: ({ active, over }) =>
                over
                  ? `${titleOf(active.id)} was moved to where ${titleOf(over.id)} was.`
                  : `${titleOf(active.id)} was dropped.`,
              onDragCancel: ({ active }) =>
                `Reordering ${titleOf(active.id)} was cancelled.`,
            },
          }}
        >
          <SortableContext
            items={list.map((project) => project.id)}
            strategy={rectSortingStrategy}
          >
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  sortable={sortable}
                  onOpen={() => onOpen(project.id)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      <ProjectFormDialog
        open={creating}
        onOpenChange={setCreating}
        title="New project"
        submitLabel="Create project"
        onSubmit={async (values) => {
          const project = await create.mutateAsync(values);
          onOpen(project.id);
        }}
      />
    </section>
  );
}
