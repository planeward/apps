import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { ExperienceView } from "@/components/experience-view";
import { pageTitle } from "@/lib/title";

const searchSchema = z.object({
  // A notification deep link: `/experience?thread=<id>`. It only picks which
  // thread to show; the API decides whether the viewer can see it.
  thread: z.uuid().optional().catch(undefined),
});

export const Route = createFileRoute("/experience/")({
  validateSearch: searchSchema,
  head: () => ({ meta: [pageTitle("Threads")] }),
  component: ExperiencePage,
});

function ExperiencePage() {
  const { thread } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ExperienceView
      threadId={thread ?? null}
      onOpen={(id) => void navigate({ search: { thread: id } })}
      onNew={() => void navigate({ to: "/experience/new" })}
      onBack={() => void navigate({ search: {} })}
    />
  );
}
