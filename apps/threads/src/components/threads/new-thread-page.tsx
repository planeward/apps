import { ArrowLeftIcon } from "lucide-react";

import { can } from "@repo/planeward/client";
import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";

import { useThreadMutation } from "@/lib/queries";
import { useViewerClaims } from "@/lib/use-viewer-claims";

import { ThreadForm, type ThreadDraft } from "./thread-form";

export function NewThreadPage({
  onCreated,
  onBack,
}: {
  onCreated: (threadId: string) => void;
  onBack: () => void;
}) {
  const claims = useViewerClaims();
  const create = useThreadMutation((api, draft: ThreadDraft) =>
    api<{ data: { id: string } }>("/api/threads", {
      method: "POST",
      body: draft,
    })
  );

  return (
    <section className="flex flex-col gap-4">
      <Button variant="ghost" size="sm" className="self-start" onClick={onBack}>
        <ArrowLeftIcon data-icon="inline-start" />
        All threads
      </Button>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">New thread</h1>
        <p className="text-muted-foreground text-sm">
          Start a conversation in this channel. Type @ to mention someone.
        </p>
      </header>
      {!claims ? (
        <Skeleton className="h-80 w-full" />
      ) : can(claims, "threads.create") ? (
        <ThreadForm
          submitLabel="Post thread"
          editorClassName="min-h-80 md:min-h-96"
          onCancel={onBack}
          onSubmit={async (draft) => {
            const { data } = await create.mutateAsync(draft);
            onCreated(data.id);
          }}
        />
      ) : (
        <p className="bg-muted text-muted-foreground rounded-lg px-3 py-2 text-sm">
          You don’t have permission to start threads in this channel.
        </p>
      )}
    </section>
  );
}
