import { useState } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { ChartBarIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";

import { queryKeys, useApi, usePollList } from "@/lib/queries";

import { FrameGate } from "./frame-gate";
import { PollCard } from "./polls/poll-card";
import { PollComposer, type PollDraft } from "./polls/poll-composer";

function PollsPage() {
  const api = useApi();
  const queryClient = useQueryClient();
  const query = usePollList();
  const [composing, setComposing] = useState(false);
  const polls = query.data?.pages.flatMap((page) => page.data) ?? [];
  // From the server, which checks the same rule on POST.
  const canCreate = query.data?.pages[0]?.rights.create ?? false;

  async function create(draft: PollDraft) {
    await api("/api/polls", { method: "POST", body: draft });
    toast.success("Poll created");
    await queryClient.invalidateQueries({ queryKey: queryKeys.polls });
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Polls</h1>
          <p className="text-muted-foreground text-sm">
            Vote on what’s next for the community.
          </p>
        </div>
        {canCreate ? (
          <Button onClick={() => setComposing(true)}>
            <PlusIcon />
            New poll
          </Button>
        ) : null}
      </header>

      {query.isPending ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : query.isError ? (
        <p role="alert" className="text-destructive text-sm">
          {query.error.message}
        </p>
      ) : polls.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ChartBarIcon />
            </EmptyMedia>
            <EmptyTitle>No polls yet</EmptyTitle>
            <EmptyDescription>
              {canCreate
                ? "Start one with New poll."
                : "Polls the team starts show up here."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {polls.map((poll) => (
            <PollCard key={poll.id} poll={poll} />
          ))}
        </div>
      )}

      {query.hasNextPage ? (
        <Button
          variant="outline"
          className="self-center"
          isPending={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Load more
        </Button>
      ) : null}

      {canCreate ? (
        <PollComposer
          open={composing}
          onOpenChange={setComposing}
          onSubmit={create}
        />
      ) : null}
    </>
  );
}

export function ExperienceView() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <PollsPage />
      </FrameGate>
    </main>
  );
}
