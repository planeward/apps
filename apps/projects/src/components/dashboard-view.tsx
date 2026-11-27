import { can } from "@repo/planeward/client";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";

import { useViewerClaims } from "@/lib/use-viewer-claims";

import { DashboardStats, SetupCards } from "./dashboard-overview";
import { FrameGate } from "./frame-gate";
import { SharedProjectsCard, SharedProjectView } from "./shared-projects";

type DashboardNav = {
  projectId: string | null;
  owner: string | null;
  onOpenProject: (id: string) => void;
  onOwner: (owner: string | null) => void;
  onBack: () => void;
};

function DashboardContent(nav: DashboardNav) {
  // UI gate only; every dashboard API route requires role "admin", and the
  // shared-project routes also the dashboard permission `boards.view`.
  const claims = useViewerClaims();

  if (!claims) return <Skeleton className="h-48 w-full" />;

  if (claims.role !== "admin") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Staff only</CardTitle>
          <CardDescription>
            The dashboard is for workspace staff.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const canView = can(claims, "boards.view");
  if (nav.projectId && canView) {
    return (
      <SharedProjectView
        key={nav.projectId}
        projectId={nav.projectId}
        onBack={nav.onBack}
      />
    );
  }

  return (
    <>
      <DashboardStats />
      {canView ? (
        <SharedProjectsCard
          owner={nav.owner}
          onOwner={nav.onOwner}
          onOpen={nav.onOpenProject}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Shared projects</CardTitle>
            <CardDescription>
              Viewing projects members share with coaches needs the{" "}
              <strong>View shared projects</strong> permission. Turn it on for
              your role on the workspace role pages.
            </CardDescription>
          </CardHeader>
        </Card>
      )}
      <SetupCards />
    </>
  );
}

export function DashboardView(nav: DashboardNav) {
  return (
    <main className="flex flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <DashboardContent {...nav} />
      </FrameGate>
    </main>
  );
}
