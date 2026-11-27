import { can } from "@repo/planeward/client";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";

import { useViewerClaims } from "@/lib/use-viewer-claims";

import { DashboardSetupCards, DashboardStatsGrid } from "./dashboard-overview";
import { PollsTable } from "./dashboard/polls-table";
import { FrameGate } from "./frame-gate";

function DashboardContent() {
  // UI gate only; every dashboard API route also requires role "admin", and
  // writes the dashboard permission `dashboard.manage` or `announce.send`.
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

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Polls</h1>
        <p className="text-muted-foreground text-sm">
          Results and poll management across your community’s channels.
        </p>
      </header>
      <DashboardStatsGrid />
      <PollsTable
        canManage={can(claims, "dashboard.manage")}
        canAnnounce={can(claims, "announce.send")}
      />
      <DashboardSetupCards />
    </>
  );
}

export function DashboardView() {
  return (
    <main className="flex flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <DashboardContent />
      </FrameGate>
    </main>
  );
}
