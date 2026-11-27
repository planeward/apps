import { useState } from "react";

import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ColumnsIcon,
  PaletteIcon,
  PencilIcon,
  SettingsIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";

import { COLOR_LABEL } from "@/lib/display";
import {
  errorMessage,
  useDeleteProject,
  useUpdateProject,
} from "@/lib/queries";
import {
  PROJECT_COLORS,
  type ProjectColor,
  type UpdateProjectInput,
} from "@/lib/task-input";
import type { ProjectJson, StatusJson, TaskJson } from "@/lib/types";

import { ColorDot } from "./bits";
import { ColumnsDialog } from "./columns-dialog";
import { ConfirmDialog } from "./confirm-dialog";
import { ProjectFormDialog } from "./project-form-dialog";

/** Rename, color, Columns, Share with coaches, archive and delete. */
export function ProjectSettingsMenu({
  project,
  statuses,
  tasks,
  onDeleted,
}: {
  project: ProjectJson;
  statuses: StatusJson[];
  tasks: TaskJson[];
  onDeleted: () => void;
}) {
  const update = useUpdateProject(project.id);
  const remove = useDeleteProject(project.id);
  const [editing, setEditing] = useState(false);
  const [editingColumns, setEditingColumns] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const archived = project.archivedAt !== null;

  function save(input: UpdateProjectInput, success?: string) {
    update.mutate(input, {
      onSuccess: () => (success ? toast.success(success) : undefined),
      onError: (error) => toast.error(errorMessage(error)),
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="sm" aria-label="Project settings">
              <SettingsIcon data-icon="inline-start" />
              Settings
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => setEditing(true)}>
              <PencilIcon />
              Rename
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <PaletteIcon />
                Color
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup
                  value={project.color}
                  onValueChange={(color) =>
                    save({ color: color as ProjectColor })
                  }
                >
                  {PROJECT_COLORS.map((color) => (
                    <DropdownMenuRadioItem key={color} value={color}>
                      <ColorDot color={color} />
                      {COLOR_LABEL[color]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem
              disabled={archived}
              onClick={() => setEditingColumns(true)}
            >
              <ColumnsIcon />
              Columns
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuCheckboxItem
              checked={project.sharedWithStaff}
              onCheckedChange={(checked) =>
                save(
                  { sharedWithStaff: checked },
                  checked
                    ? "Shared with coaches. Staff can now view this board."
                    : "No longer shared with coaches."
                )
              }
            >
              Share with coaches
            </DropdownMenuCheckboxItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              onClick={() =>
                save(
                  { archived: !archived },
                  archived ? "Project restored." : "Project archived."
                )
              }
            >
              {archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
              {archived ? "Unarchive" : "Archive"}
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setDeleting(true)}
            >
              <Trash2Icon />
              Delete project
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <ProjectFormDialog
        open={editing}
        onOpenChange={setEditing}
        title="Edit project"
        submitLabel="Save"
        initial={{
          name: project.name,
          description: project.description,
          color: project.color as ProjectColor,
        }}
        onSubmit={async (values) => {
          await update.mutateAsync(values);
        }}
      />
      <ColumnsDialog
        projectId={project.id}
        statuses={statuses}
        tasks={tasks}
        open={editingColumns}
        onOpenChange={setEditingColumns}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this project?"
        description="The project, its columns and all of its tasks will be deleted. This can't be undone. Archive it instead to keep it."
        confirmLabel="Delete project"
        onConfirm={async () => {
          await remove.mutateAsync();
          onDeleted();
        }}
      />
    </>
  );
}
