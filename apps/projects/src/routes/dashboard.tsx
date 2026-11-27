import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { DashboardView } from "@/components/dashboard-view";
import { pageTitle } from "@/lib/title";

const searchSchema = z.object({
  // A shared project to open read-only; the API returns 404 unless it's shared.
  project: z.uuid().optional().catch(undefined),
  // `<member|staff>:<id>` to list one owner's shared projects.
  owner: z.string().max(200).optional().catch(undefined),
});

export const Route = createFileRoute("/dashboard")({
  validateSearch: searchSchema,
  head: () => ({ meta: [pageTitle("Dashboard")] }),
  component: DashboardPage,
});

function DashboardPage() {
  const { project, owner } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <DashboardView
      projectId={project ?? null}
      owner={owner ?? null}
      onOpenProject={(id) => void navigate({ search: { project: id, owner } })}
      onOwner={(next) => void navigate({ search: next ? { owner: next } : {} })}
      onBack={() => void navigate({ search: owner ? { owner } : {} })}
    />
  );
}
