import { createFileRoute } from "@tanstack/react-router";

import { NewThreadView } from "@/components/experience-view";
import { pageTitle } from "@/lib/title";

export const Route = createFileRoute("/experience/new")({
  head: () => ({ meta: [pageTitle("New thread")] }),
  component: NewThreadRoute,
});

function NewThreadRoute() {
  const navigate = Route.useNavigate();
  return (
    <NewThreadView
      onCreated={(id) =>
        void navigate({ to: "/experience", search: { thread: id } })
      }
      onBack={() => void navigate({ to: "/experience" })}
    />
  );
}
