import type { ReactNode } from "react";

import { can } from "@repo/planeward/client";

import { useViewerClaims } from "@/lib/use-viewer-claims";

import { FrameGate } from "./frame-gate";
import { NewThreadPage } from "./threads/new-thread-page";
import { ThreadList } from "./threads/thread-list";
import { ThreadView } from "./threads/thread-view";

function ExperienceShell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <FrameGate>{children}</FrameGate>
    </main>
  );
}

/**
 * The member forum: the thread list, or one thread. Community permissions
 * from the token decide what to show; the API enforces them.
 */
export function ExperienceView({
  threadId,
  onOpen,
  onNew,
  onBack,
}: {
  threadId: string | null;
  onOpen: (threadId: string) => void;
  onNew: () => void;
  onBack: () => void;
}) {
  const claims = useViewerClaims();
  return (
    <ExperienceShell>
      {threadId ? (
        <ThreadView key={threadId} threadId={threadId} onBack={onBack} />
      ) : (
        <ThreadList
          canCreate={can(claims, "threads.create")}
          canModerate={can(claims, "threads.moderate")}
          onOpen={onOpen}
          onNew={onNew}
        />
      )}
    </ExperienceShell>
  );
}

/** `/experience/new`: start a thread on its own page. */
export function NewThreadView({
  onCreated,
  onBack,
}: {
  onCreated: (threadId: string) => void;
  onBack: () => void;
}) {
  return (
    <ExperienceShell>
      <NewThreadPage onCreated={onCreated} onBack={onBack} />
    </ExperienceShell>
  );
}
