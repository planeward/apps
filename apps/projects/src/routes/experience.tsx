import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { ExperienceView } from "@/components/experience-view";
import { pageTitle } from "@/lib/title";

const searchSchema = z.object({
  // Which project to open. It only picks what to show; the API returns 404
  // for a project the viewer doesn't own.
  project: z.uuid().optional().catch(undefined),
  tab: z.enum(["projects", "my-tasks"]).optional().catch(undefined),
});

export const Route = createFileRoute("/experience")({
  validateSearch: searchSchema,
  head: () => ({ meta: [pageTitle("Projects")] }),
  component: ExperiencePage,
});

function ExperiencePage() {
  const { project, tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ExperienceView
      projectId={project ?? null}
      tab={tab ?? "projects"}
      onOpenProject={(id) => void navigate({ search: { project: id, tab } })}
      onTab={(next) =>
        void navigate({ search: next === "projects" ? {} : { tab: next } })
      }
      onBack={() => void navigate({ search: tab ? { tab } : {} })}
    />
  );
}
