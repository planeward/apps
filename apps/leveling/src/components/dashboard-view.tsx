import { can } from "@repo/planeward/client";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";

import { useDashboardLadder } from "@/lib/queries";
import { useViewerClaims } from "@/lib/use-viewer-claims";

import { AnnounceCard } from "./announce-card";
import { DashboardOverview } from "./dashboard-overview";
import { FrameGate } from "./frame-gate";
import { LadderEditor } from "./ladder-editor";
import { LevelDistribution } from "./level-distribution";
import { MembersTable } from "./members-table";
import { RulesForm } from "./rules-form";

function LadderSection({ canManage }: { canManage: boolean }) {
  const ladder = useDashboardLadder();
  if (ladder.isPending) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-96 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (ladder.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {ladder.error.message}
      </p>
    );
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <LadderEditor data={ladder.data} canManage={canManage} />
      <LevelDistribution data={ladder.data} />
    </div>
  );
}

function DashboardContent() {
  // UI gate only; every dashboard API route also requires role "admin", and
  // writes the dashboard permissions `levels.manage` / `xp.adjust` (level-up
  // messages and their test are `levels.manage`).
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

  const canManage = can(claims, "levels.manage");
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Leveling</h1>
        <p className="text-muted-foreground text-sm">
          Members earn XP for taking part and climb your ladder. Each level is a
          badge on their profile.
        </p>
      </header>
      <LadderSection canManage={canManage} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <RulesForm canManage={canManage} />
        <AnnounceCard canManage={canManage} />
      </div>
      <MembersTable canAdjust={can(claims, "xp.adjust")} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <DashboardOverview />
      </div>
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
