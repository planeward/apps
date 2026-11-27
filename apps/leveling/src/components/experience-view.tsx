import { PartyPopperIcon } from "lucide-react";

import { Card, CardContent } from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";

import { useMe } from "@/lib/queries";
import { useViewerClaims } from "@/lib/use-viewer-claims";

import { EarnCard } from "./earn-card";
import { FrameGate } from "./frame-gate";
import { LadderStrip } from "./ladder-strip";
import { LeaderboardCard } from "./leaderboard-card";
import { LevelCard } from "./level-card";

function ExperienceContent({ celebrate }: { celebrate: boolean }) {
  const claims = useViewerClaims();
  const me = useMe();

  if (me.isPending) {
    return (
      <>
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </>
    );
  }

  if (me.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {me.error.message}
      </p>
    );
  }

  const member = me.data.member;
  const currentLevel = member && !member.hidden ? member.progress.level : null;

  return (
    <>
      {celebrate && member && !member.hidden ? (
        <Card role="status">
          <CardContent className="flex items-center gap-3">
            <PartyPopperIcon className="size-5 shrink-0" aria-hidden />
            <p className="text-sm">
              <span className="font-medium">
                You’re level {member.progress.level}: {member.progress.name}.
              </span>{" "}
              Thanks for showing up.
            </p>
          </CardContent>
        </Card>
      ) : null}
      <LevelCard me={me.data} claims={claims} />
      <LadderStrip ladder={me.data.ladder} currentLevel={currentLevel} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <LeaderboardCard viewerMemberId={member?.memberId ?? null} />
        <EarnCard rules={me.data.rules} />
      </div>
    </>
  );
}

export function ExperienceView({ celebrate = false }: { celebrate?: boolean }) {
  return (
    <main className="flex flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <ExperienceContent celebrate={celebrate} />
      </FrameGate>
    </main>
  );
}
